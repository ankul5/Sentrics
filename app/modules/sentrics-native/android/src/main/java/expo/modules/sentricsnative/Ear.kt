package expo.modules.sentricsnative

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.ToneGenerator
import android.os.Build
import android.os.SystemClock
import android.util.Base64
import android.util.Log
import androidx.annotation.RequiresApi
import androidx.core.content.ContextCompat
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.max
import kotlin.math.sqrt

/**
 * Records one spoken command, with the phone locked too, through the rider's
 * earbuds or helmet headset when one is connected.
 *
 * It records by itself instead of letting speech recognition open the mic: that way
 * it can choose the earbuds, beep once they are really listening, and keep the
 * recording for a second try. RideService must hold the microphone type.
 */
@RequiresApi(Build.VERSION_CODES.TIRAMISU)
internal class Ear(private val context: Context) {
  private val audio = context.getSystemService(AudioManager::class.java)
  private val file = File(context.cacheDir, "sentrics-command.wav")

  /** One at a time, in order. */
  private val worker = Executors.newSingleThreadExecutor()

  /** Goes up on every listen and every stop, so an older recording knows it is over. */
  private val turn = AtomicInteger()
  private var focus: AudioFocusRequest? = null

  fun listen(done: (Map<String, Any?>) -> Unit) {
    val mine = turn.incrementAndGet()
    worker.execute {
      done(
        try {
          record(mine)
        } catch (e: Exception) {
          Log.w(TAG, "Recording failed", e)
          result("failed")
        }
      )
    }
  }

  fun stop() {
    turn.incrementAndGet()
  }

  /** Lets music play again and deletes the recording. */
  fun release() {
    worker.execute {
      focus?.let { audio.abandonAudioFocusRequest(it) }
      focus = null
      file.delete()
    }
  }

  fun destroy() {
    stop()
    release()
    worker.shutdown()
  }

  fun readBase64(): String? = if (file.exists()) Base64.encodeToString(file.readBytes(), Base64.NO_WRAP) else null

  private fun result(status: String, mic: AudioDeviceInfo? = null, speech: Boolean = false, ms: Int = 0) = mapOf(
    "status" to status,
    "path" to if (status == "ok") file.absolutePath else null,
    "mic" to when (mic?.type) {
      null, AudioDeviceInfo.TYPE_BUILTIN_MIC -> "phone"
      AudioDeviceInfo.TYPE_BLUETOOTH_SCO, AudioDeviceInfo.TYPE_BLE_HEADSET -> "bluetooth"
      else -> "wired"
    },
    "micName" to mic?.productName?.toString(),
    "speech" to speech,
    "ms" to ms
  )

  @SuppressLint("MissingPermission")
  private fun record(mine: Int): Map<String, Any?> {
    if (mine != turn.get()) return result("cancelled")
    if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
      return result("permission")
    // A phone or WhatsApp call owns the mic and the earbuds.
    if (!phoneIsFree()) return result("in-call")

    holdFocus()
    val headset = bluetoothHeadset()
    var recorder: AudioRecord? = null
    try {
      val linked = headset != null && connect(headset, mine)
      if (headset != null && !linked) disconnect()
      if (mine != turn.get()) return result("cancelled")

      val format = AudioFormat.Builder()
        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
        .setSampleRate(RATE)
        .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
        .build()
      val smallest = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
      val rec = AudioRecord.Builder()
        .setAudioSource(MediaRecorder.AudioSource.VOICE_RECOGNITION)
        .setAudioFormat(format)
        .setBufferSizeInBytes(max(smallest * 4, RATE))
        .build()
      recorder = rec
      if (linked) {
        audio.getDevices(AudioManager.GET_DEVICES_INPUTS)
          .firstOrNull { it.type == headset!!.type && it.address == headset.address }
          ?.let { rec.setPreferredDevice(it) }
      }
      rec.startRecording()
      if (rec.recordingState != AudioRecord.RECORDSTATE_RECORDING) return result("failed")

      val chunk = ShortArray(CHUNK)

      // A Bluetooth mic sends pure silence until it is up. Wait for real sound.
      val warmUntil = SystemClock.elapsedRealtime() + WARM_MS
      while (SystemClock.elapsedRealtime() < warmUntil) {
        if (mine != turn.get()) return result("cancelled")
        val n = rec.read(chunk, 0, CHUNK)
        if (n < 0) return result("failed")
        if ((0 until n).any { chunk[it].toInt() != 0 }) break
      }
      if (rec.activeRecordingConfiguration?.isClientSilenced == true) return result("silenced", rec.routedDevice)

      beep(linked)
      // Throw away what was recorded during the beep.
      var skip = BEEP_SKIP_MS * RATE / 1000
      while (skip > 0) {
        val n = rec.read(chunk, 0, CHUNK)
        if (n <= 0) return result("failed")
        skip -= n
      }

      val sound = ByteArrayOutputStream()
      val bytes = ByteBuffer.allocate(CHUNK * 2).order(ByteOrder.LITTLE_ENDIAN)
      var ms = 0
      var floor = Double.MAX_VALUE // how loud it is around the rider when nobody speaks
      var loudInARow = 0
      var speech = false
      var quietMs = 0
      while (ms < MAX_MS) {
        if (mine != turn.get()) return result("cancelled")
        val n = rec.read(chunk, 0, CHUNK)
        if (n <= 0) break
        bytes.clear()
        var sum = 0.0
        for (i in 0 until n) {
          val v = chunk[i].toInt()
          sum += (v * v).toDouble()
          bytes.putShort(chunk[i])
        }
        sound.write(bytes.array(), 0, n * 2)
        val step = n * 1000 / RATE
        ms += step

        val level = sqrt(sum / n)
        // Drops at once, rises slowly, so wind counts as background and speech does not.
        floor = if (level < floor) level else floor + (level - floor) * 0.003
        if (level > max(floor * 2.2, 200.0)) {
          loudInARow++
          if (loudInARow >= 3) speech = true
          quietMs = 0
        } else {
          loudInARow = 0
          quietMs += step
        }
        if (speech && quietMs >= END_SILENCE_MS) break
        if (!speech && ms >= NO_SPEECH_MS) break
      }
      if (rec.activeRecordingConfiguration?.isClientSilenced == true) return result("silenced", rec.routedDevice)

      val used = rec.routedDevice
      writeWav(sound.toByteArray())
      return result("ok", used, speech, ms)
    } finally {
      recorder?.let {
        try {
          it.stop()
        } catch (_: IllegalStateException) {
        }
        it.release()
      }
      // Back to music quality straight away; replies play like music.
      if (headset != null) disconnect()
    }
  }

  /** Our own last recording can take a moment to hand the earbuds back, so look more than once. */
  private fun phoneIsFree(): Boolean {
    repeat(10) {
      if (audio.mode == AudioManager.MODE_NORMAL) return true
      Thread.sleep(60)
    }
    return false
  }

  /** The headset the rider hears music through. A smartwatch can also offer itself for calls. */
  private fun bluetoothHeadset(): AudioDeviceInfo? {
    val able = audio.availableCommunicationDevices.filter {
      it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || it.type == AudioDeviceInfo.TYPE_BLE_HEADSET
    }
    val music = audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
      .filter { it.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP || it.type == AudioDeviceInfo.TYPE_BLE_HEADSET }
      .map { it.address }
    return able.firstOrNull { it.address in music } ?: able.firstOrNull()
  }

  /** Switches the earbuds to call mode, the only one where their mic works. */
  private fun connect(device: AudioDeviceInfo, mine: Int): Boolean {
    audio.mode = AudioManager.MODE_IN_COMMUNICATION
    if (!audio.setCommunicationDevice(device)) return false
    val until = SystemClock.elapsedRealtime() + CONNECT_MS
    while (SystemClock.elapsedRealtime() < until && mine == turn.get()) {
      if (audio.communicationDevice?.id == device.id) return true
      Thread.sleep(50)
    }
    return false
  }

  private fun disconnect() {
    audio.clearCommunicationDevice()
    audio.mode = AudioManager.MODE_NORMAL
  }

  private fun holdFocus() {
    if (focus != null) return
    val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
      .setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_ASSISTANT)
          .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
          .build()
      )
      .build()
    if (audio.requestAudioFocus(request) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) focus = request
  }

  private fun beep(throughHeadset: Boolean) {
    try {
      val tone = ToneGenerator(if (throughHeadset) AudioManager.STREAM_VOICE_CALL else AudioManager.STREAM_MUSIC, 80)
      tone.startTone(ToneGenerator.TONE_PROP_BEEP, 150)
      Thread.sleep(170)
      tone.release()
    } catch (e: RuntimeException) {
      Log.w(TAG, "No beep", e)
    }
  }

  private fun writeWav(pcm: ByteArray) {
    val head = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)
      .put("RIFF".toByteArray()).putInt(36 + pcm.size).put("WAVE".toByteArray())
      .put("fmt ".toByteArray()).putInt(16).putShort(1).putShort(1)
      .putInt(RATE).putInt(RATE * 2).putShort(2).putShort(16)
      .put("data".toByteArray()).putInt(pcm.size)
    file.outputStream().use {
      it.write(head.array())
      it.write(pcm)
    }
  }

  private companion object {
    const val TAG = "SentricsEar"
    const val RATE = 16_000
    const val CHUNK = 640 // 40 ms
    const val CONNECT_MS = 4_000L
    const val WARM_MS = 1_500L
    const val BEEP_SKIP_MS = 220
    const val MAX_MS = 10_000
    const val NO_SPEECH_MS = 6_000
    const val END_SILENCE_MS = 1_200
  }
}
