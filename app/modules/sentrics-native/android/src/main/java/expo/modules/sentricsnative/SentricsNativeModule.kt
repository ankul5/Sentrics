package expo.modules.sentricsnative

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.telecom.TelecomManager
import android.telephony.SmsManager
import android.telephony.SubscriptionManager
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

/**
 * Sends SMS from the rider's own SIM with no user tap, and places calls directly.
 * JS: requireOptionalNativeModule('SentricsNative') — absent in Expo Go.
 */
class SentricsNativeModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  /** Needs Android 13, where speech recognition can be given a recording. */
  private var ear: Ear? = null

  private fun ear(): Ear? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return null
    return ear ?: Ear(context.applicationContext).also { ear = it }
  }

  private var duck: Duck? = null

  private fun duck(): Duck? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return null
    return duck ?: Duck(context.applicationContext).also { duck = it }
  }

  override fun definition() = ModuleDefinition {
    Name("SentricsNative")

    // Resolves "sent", "failed:<reason>" or "timeout".
    AsyncFunction("sendSms") { number: String, text: String, subscriptionId: Int?, promise: Promise ->
      sendSms(number, text, subscriptionId, promise)
    }

    // Returns true once a call (or, without permission, the dialer) was started.
    Function("call") { number: String ->
      placeCall(number)
    }

    // ---- Running in the background: see RideService.kt ----

    Events("onRideAction", "onRideFix")

    OnCreate {
      RideService.onAction = { name -> sendEvent("onRideAction", mapOf("name" to name)) }
      RideService.onFix = { fix -> sendEvent("onRideFix", fix) }
    }

    OnDestroy {
      RideService.onAction = null
      RideService.onFix = null
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) ear?.destroy()
      ear = null
    }

    // ---- Hands-free commands: see Ear.kt ----

    Function("canListenHandsFree") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
    }

    AsyncFunction("listenHandsFree") { promise: Promise ->
      val e = ear()
      if (e == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) promise.resolve(mapOf("status" to "failed"))
      else e.listen { promise.resolve(it) }
    }

    AsyncFunction("readRecording") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) ear?.readBase64() else null
    }

    Function("stopListening") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) ear?.stop()
    }

    Function("releaseEar") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) ear?.release()
    }

    // ---- Spoken directions: see Duck.kt ----

    // Turns music down. False during a call, when nothing should be said.
    Function("musicDown") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) duck()?.down() ?: true else true
    }

    Function("musicUp") {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) duck?.up()
    }

    Function("runInBackground") { mode: String, since: Double, title: String, text: String ->
      try {
        RideService.run(context, mode, since.toLong(), title, text)
        true
      } catch (_: Exception) {
        false
      }
    }

    Function("stopBackground") {
      RideService.stop(context)
    }

    Function("notice") { title: String, text: String ->
      RideService.notice(context, title, text)
    }

    Function("showAlert") { title: String, text: String ->
      RideService.showAlert(context, title, text)
      openOverLock()
    }

    Function("clearAlert") {
      RideService.clearAlert(context)
      overLock(false)
    }

    Function("showCard") { title: String, text: String, keep: Boolean ->
      RideService.showCard(context, title, text, keep)
    }

    Function("hideCard") {
      RideService.hideCard(context)
    }

    // ---- Special permissions, granted on their own Settings pages ----

    Function("canAppearOnTop") {
      Settings.canDrawOverlays(context)
    }

    Function("askAppearOnTop") {
      openSettings(Settings.ACTION_MANAGE_OVERLAY_PERMISSION)
    }

    Function("isBatteryUnrestricted") {
      context.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(context.packageName)
    }

    Function("askBatteryUnrestricted") {
      openSettings(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS)
    }
  }

  private fun openSettings(action: String): Boolean = try {
    context.startActivity(
      Intent(action, Uri.parse("package:${context.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    )
    true
  } catch (_: Exception) {
    false
  }

  /** Lets the alert screen show, and wake the display, while the phone is locked. */
  private fun overLock(on: Boolean) {
    val activity = appContext.currentActivity ?: return
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O_MR1) return
    activity.runOnUiThread {
      activity.setShowWhenLocked(on)
      activity.setTurnScreenOn(on)
    }
  }

  private fun openOverLock() {
    overLock(true)
    // Without "Appear on top" Android blocks this; the notification still shows.
    if (!Settings.canDrawOverlays(context)) return
    try {
      RideService.launchIntent(context)?.let { context.startActivity(it) }
    } catch (_: Exception) {
    }
  }

  private fun granted(permission: String) =
    ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

  /** Two SIMs set to "ask every time" would make Android ask which one, with nobody there to answer. */
  private fun anySimIfNoDefault(): Int? {
    if (SubscriptionManager.getDefaultSmsSubscriptionId() != SubscriptionManager.INVALID_SUBSCRIPTION_ID) return null
    return SubscriptionManager.getDefaultSubscriptionId().takeIf { it != SubscriptionManager.INVALID_SUBSCRIPTION_ID }
  }

  /** The same for calls: pick the first SIM when none is set as default. */
  @SuppressLint("MissingPermission")
  private fun callExtras(telecom: TelecomManager): Bundle {
    val extras = Bundle()
    if (granted(Manifest.permission.READ_PHONE_STATE) && telecom.getDefaultOutgoingPhoneAccount("tel") == null) {
      telecom.callCapablePhoneAccounts.firstOrNull()
        ?.let { extras.putParcelable(TelecomManager.EXTRA_PHONE_ACCOUNT_HANDLE, it) }
    }
    return extras
  }

  @SuppressLint("MissingPermission")
  private fun smsManager(subId: Int?): SmsManager =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val base = context.getSystemService(SmsManager::class.java)
      val id = subId ?: anySimIfNoDefault()
      if (id != null) base.createForSubscriptionId(id) else base
    } else {
      @Suppress("DEPRECATION")
      (subId ?: anySimIfNoDefault())?.let { SmsManager.getSmsManagerForSubscriptionId(it) } ?: SmsManager.getDefault()
    }

  private fun sendSms(number: String, text: String, subId: Int?, promise: Promise) {
    if (!granted(Manifest.permission.SEND_SMS)) {
      promise.resolve("failed:permission")
      return
    }
    val ctx = context
    val manager = smsManager(subId)
    val parts = manager.divideMessage(text)
    val action = "${ctx.packageName}.SENTRICS_SMS_SENT.${UUID.randomUUID()}"
    val remaining = AtomicInteger(parts.size)
    val anyFailed = AtomicBoolean(false)
    val settled = AtomicBoolean(false)
    val handler = Handler(Looper.getMainLooper())

    lateinit var receiver: BroadcastReceiver
    fun finish(result: String) {
      if (!settled.compareAndSet(false, true)) return
      handler.removeCallbacksAndMessages(null)
      try {
        ctx.unregisterReceiver(receiver)
      } catch (_: Exception) {
      }
      promise.resolve(result)
    }

    receiver = object : BroadcastReceiver() {
      override fun onReceive(c: Context?, intent: Intent?) {
        if (resultCode != Activity.RESULT_OK) anyFailed.set(true)
        if (remaining.decrementAndGet() == 0) {
          finish(if (anyFailed.get()) "failed:$resultCode" else "sent")
        }
      }
    }

    val filter = IntentFilter(action)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ctx.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
    } else {
      @Suppress("UnspecifiedRegisterReceiverFlag")
      ctx.registerReceiver(receiver, filter)
    }

    val sent = ArrayList<PendingIntent>(parts.size)
    for (i in parts.indices) {
      val intent = Intent(action).setPackage(ctx.packageName)
      sent.add(
        PendingIntent.getBroadcast(
          ctx, i, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
      )
    }

    handler.postDelayed({ finish("timeout") }, 30_000)

    try {
      if (parts.size > 1) {
        manager.sendMultipartTextMessage(number, null, parts, sent, null)
      } else {
        manager.sendTextMessage(number, null, text, sent[0], null)
      }
    } catch (e: Exception) {
      finish("failed:${e.message ?: "exception"}")
    }
  }

  private fun placeCall(number: String): Boolean {
    val uri = Uri.parse("tel:${Uri.encode(number)}")
    if (granted(Manifest.permission.CALL_PHONE)) {
      try {
        // Goes through the phone system, so it also works with the screen locked,
        // where Android would block opening a call screen ourselves.
        val telecom = context.getSystemService(TelecomManager::class.java)
        telecom.placeCall(uri, callExtras(telecom))
        return true
      } catch (_: Exception) {
        // Fall through to the dialer.
      }
    }
    return try {
      val intent = Intent(Intent.ACTION_DIAL, uri)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
      true
    } catch (_: Exception) {
      false
    }
  }
}
