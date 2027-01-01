package expo.modules.sentricsnative

import android.Manifest
import android.annotation.SuppressLint
import android.app.ActivityManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/**
 * Keeps Sentrics alive while the phone is locked or another app is open: during a
 * ride, while an SOS goes out, and while a helmet is linked so its SOS button works.
 *
 * It is a headless-JS service on purpose: React Native stops JS timers when the
 * activity pauses unless such a task is running, and the SOS countdown is a timer.
 * It also does its own GPS, because expo-location stops watching in the background.
 */
class RideService : HeadlessJsTaskService() {
  private var gps: LocationListener? = null
  private var claimedTypes = 0

  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig =
    HeadlessJsTaskConfig(TASK, Arguments.createMap(), 0, true)

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_START -> if (current != null) {
        refresh()
      } else {
        if (goForeground()) {
          current = this
          super.onStartCommand(intent, flags, startId)
          if (mode != READY) startGps()
        } else {
          onAction?.invoke("failed")
          stopSelf()
        }
      }
      ACTION_END, ACTION_CANCEL, ACTION_NOT_RIDING, ACTION_RIDING -> {
        onAction?.invoke(
          when (intent.action) {
            ACTION_END -> "end"
            ACTION_NOT_RIDING -> "notRiding"
            ACTION_RIDING -> "riding"
            else -> "cancel"
          }
        )
        // The app itself is gone: there is no ride left to keep alive.
        if (onAction == null || current == null) stopSelf()
      }
      else -> if (current == null) stopSelf()
    }
    // A killed ride can't be resumed halfway, so don't restart into an empty one.
    return START_NOT_STICKY
  }

  /** Swiping the app away ends its JS, and crash detection with it. Say so rather than fail silently. */
  override fun onTaskRemoved(rootIntent: Intent?) {
    clearAlert(this)
    if (!keepCard) hideCard(this)
    notice(
      this,
      if (mode == RIDE) "Ride ended: Sentrics was closed" else "Sentrics was closed",
      "Helmet SOS and crash detection are off. Tap to open."
    )
    super.onTaskRemoved(rootIntent)
    stopSelf()
  }

  override fun onDestroy() {
    stopGps()
    if (current === this) current = null
    super.onDestroy()
  }

  private fun granted(permission: String) =
    ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED

  /** Android refuses a service type whose permission is missing, so claim only what we hold. */
  private fun allowedTypes(): Int {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return 0
    var types = 0
    if (granted(Manifest.permission.ACCESS_FINE_LOCATION) || granted(Manifest.permission.ACCESS_COARSE_LOCATION))
      types = ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || granted(Manifest.permission.BLUETOOTH_CONNECT))
      types = types or ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE
    if (types != 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
      granted(Manifest.permission.RECORD_AUDIO) && (micClaimed() || onScreen())
    ) types = types or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
    return types
  }

  /** Android hands out the mic only while the app is open. Once claimed, it survives the lock screen. */
  private fun onScreen(): Boolean {
    val state = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(state)
    return state.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
  }

  private fun micClaimed() =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && claimedTypes and ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE != 0

  private fun goForeground(): Boolean {
    val types = allowedTypes()
    if (types == 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) return false
    if (claim(types)) return true
    // Never lose SOS and crash detection because the mic was refused.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return false
    val withoutMic = types and ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE.inv()
    return withoutMic != types && claim(withoutMic)
  }

  private fun claim(types: Int): Boolean =
    try {
      ServiceCompat.startForeground(this, RIDE_ID, rideNotification(this), types)
      claimedTypes = types
      true
    } catch (e: Exception) {
      Log.w(TAG, "startForeground refused for type $types", e)
      false
    }

  /** The mode or the text changed while running. */
  private fun refresh() {
    if (current !== this) return
    // Location may have been allowed after the helmet was linked.
    if (allowedTypes() == claimedTypes || !goForeground())
      getSystemService(NotificationManager::class.java).notify(RIDE_ID, rideNotification(this))
    // Waiting for the helmet needs no GPS, which is what drains the battery.
    if (mode == READY) stopGps() else if (gps == null) startGps()
  }

  private fun stopGps() {
    gps?.let { getSystemService(LocationManager::class.java).removeUpdates(it) }
    gps = null
  }

  @SuppressLint("MissingPermission")
  private fun startGps() {
    val manager = getSystemService(LocationManager::class.java)
    val listener = object : LocationListener {
      override fun onLocationChanged(l: Location) {
        onFix?.invoke(
          mapOf(
            "lat" to l.latitude,
            "lng" to l.longitude,
            "speed" to if (l.hasSpeed()) l.speed.toDouble() else null,
            "heading" to if (l.hasBearing()) l.bearing.toDouble() else null,
            "accuracy" to if (l.hasAccuracy()) l.accuracy.toDouble() else null,
            "time" to l.time.toDouble()
          )
        )
      }

      // Required on Android 10 and older, where these have no default.
      override fun onProviderEnabled(provider: String) = Unit
      override fun onProviderDisabled(provider: String) = Unit
      @Deprecated("Deprecated in Java")
      override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
    }
    val fused = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && manager.hasProvider(LocationManager.FUSED_PROVIDER)
    try {
      if (fused) {
        val request = android.location.LocationRequest.Builder(1000L)
          .setQuality(android.location.LocationRequest.QUALITY_HIGH_ACCURACY)
          .setMinUpdateIntervalMillis(500L)
          .build()
        manager.requestLocationUpdates(LocationManager.FUSED_PROVIDER, request, mainExecutor, listener)
      } else {
        manager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, listener, Looper.getMainLooper())
      }
      gps = listener
    } catch (e: Exception) {
      Log.w(TAG, "GPS did not start", e)
    }
  }

  companion object {
    private const val TAG = "SentricsRide"
    private const val TASK = "SentricsRide"
    private const val RIDE_CHANNEL = "ride"
    private const val ALERT_CHANNEL = "alert"
    private const val CARD_CHANNEL = "medical"
    private const val RIDE_ID = 4101
    private const val ALERT_ID = 4102
    private const val CLOSED_ID = 4103
    private const val CARD_ID = 4104
    private const val ACTION_START = "sentrics.ride.START"
    private const val ACTION_END = "sentrics.ride.END"
    private const val ACTION_CANCEL = "sentrics.alert.CANCEL"
    private const val ACTION_NOT_RIDING = "sentrics.guard.NOT_RIDING"
    private const val ACTION_RIDING = "sentrics.guard.RIDING"
    private const val VOLT = 0xFFD4F53C.toInt()
    private const val RED = 0xFFFF4438.toInt()

    @Volatile private var current: RideService? = null
    private const val RIDE = "ride"
    private const val READY = "ready"
    private const val GUARD = "guard"
    private const val PAUSED = "paused"
    @Volatile private var mode = RIDE
    @Volatile private var startedAt = 0L
    @Volatile private var rideTitle = ""
    @Volatile private var rideText = ""
    @Volatile private var keepCard = false

    var onAction: ((String) -> Unit)? = null
    var onFix: ((Map<String, Any?>) -> Unit)? = null

    /** Starts the service, or changes what a running one does and shows. */
    fun run(context: Context, newMode: String, since: Long, title: String, text: String) {
      mode = newMode
      startedAt = since
      rideTitle = title
      rideText = text
      val service = current
      if (service != null) {
        Handler(Looper.getMainLooper()).post { service.refresh() }
        return
      }
      channels(context)
      context.getSystemService(NotificationManager::class.java).cancel(CLOSED_ID)
      // Called with the app on screen, so a plain start is allowed; the service
      // turns itself into a foreground one.
      context.startService(Intent(context, RideService::class.java).setAction(ACTION_START))
    }

    fun stop(context: Context) {
      // Forgotten straight away, so a start right after this makes a new service.
      current = null
      context.stopService(Intent(context, RideService::class.java))
    }

    /** A normal notification that stays after the service is gone. */
    fun notice(context: Context, title: String, text: String) {
      channels(context)
      val n = NotificationCompat.Builder(context, ALERT_CHANNEL)
        .setSmallIcon(R.drawable.ic_sentrics_ride)
        .setColor(VOLT)
        .setContentTitle(title)
        .setContentText(text)
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setAutoCancel(true)
        .setContentIntent(openApp(context))
        .build()
      context.getSystemService(NotificationManager::class.java).notify(CLOSED_ID, n)
    }

    private fun channels(context: Context) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val ride = NotificationChannel(RIDE_CHANNEL, "Ride and helmet", NotificationManager.IMPORTANCE_LOW)
      ride.setShowBadge(false)
      val alert = NotificationChannel(ALERT_CHANNEL, "SOS and crash alerts", NotificationManager.IMPORTANCE_HIGH)
      alert.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      // Not a "silent" channel: many phones hide those from the lock screen. Just no sound.
      val card = NotificationChannel(CARD_CHANNEL, "Medical card", NotificationManager.IMPORTANCE_DEFAULT)
      card.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      card.setSound(null, null)
      card.enableVibration(false)
      card.setShowBadge(false)
      context.getSystemService(NotificationManager::class.java).createNotificationChannels(listOf(ride, alert, card))
    }

    fun launchIntent(context: Context): Intent? =
      context.packageManager.getLaunchIntentForPackage(context.packageName)
        ?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)

    private fun openApp(context: Context): PendingIntent? = launchIntent(context)?.let {
      PendingIntent.getActivity(context, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }

    private fun action(context: Context, name: String): PendingIntent = PendingIntent.getService(
      context, 0, Intent(context, RideService::class.java).setAction(name),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )

    private fun rideNotification(context: Context): Notification =
      NotificationCompat.Builder(context, RIDE_CHANNEL)
        .setSmallIcon(R.drawable.ic_sentrics_ride)
        .setColor(VOLT)
        .setContentTitle(rideTitle)
        .setContentText(rideText)
        .setWhen(startedAt)
        .setUsesChronometer(mode == RIDE)
        .setShowWhen(mode == RIDE)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setCategory(NotificationCompat.CATEGORY_SERVICE)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
        .setContentIntent(openApp(context))
        .apply {
          when (mode) {
            RIDE -> addAction(0, "End ride", action(context, ACTION_END))
            GUARD -> addAction(0, "Not riding", action(context, ACTION_NOT_RIDING))
            PAUSED -> addAction(0, "Turn back on", action(context, ACTION_RIDING))
            else -> Unit
          }
        }
        .build()

    /** Medical details readable on the lock screen, for whoever finds the rider. */
    fun showCard(context: Context, title: String, text: String, keep: Boolean) {
      keepCard = keep
      channels(context)
      val n = NotificationCompat.Builder(context, CARD_CHANNEL)
        .setSmallIcon(R.drawable.ic_sentrics_ride)
        .setColor(RED)
        .setContentTitle(title)
        .setContentText(text.replace("\n", " · "))
        .setStyle(NotificationCompat.BigTextStyle().bigText(text))
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setShowWhen(false)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setContentIntent(openApp(context))
        .build()
      context.getSystemService(NotificationManager::class.java).notify(CARD_ID, n)
    }

    fun hideCard(context: Context) {
      keepCard = false
      context.getSystemService(NotificationManager::class.java).cancel(CARD_ID)
    }

    /** Countdown shown over whatever the rider is doing, with a Cancel button. */
    fun showAlert(context: Context, title: String, text: String) {
      channels(context)
      val open = openApp(context)
      val n = NotificationCompat.Builder(context, ALERT_CHANNEL)
        .setSmallIcon(R.drawable.ic_sentrics_ride)
        .setColor(RED)
        .setContentTitle(title)
        .setContentText(text)
        .setStyle(NotificationCompat.BigTextStyle().bigText(text))
        .setOngoing(true)
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setCategory(NotificationCompat.CATEGORY_ALARM)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setContentIntent(open)
        .setFullScreenIntent(open, true)
        .addAction(0, "Cancel, I'm OK", action(context, ACTION_CANCEL))
        .build()
      context.getSystemService(NotificationManager::class.java).notify(ALERT_ID, n)
    }

    fun clearAlert(context: Context) {
      context.getSystemService(NotificationManager::class.java).cancel(ALERT_ID)
    }
  }
}
