package expo.modules.sentricsnative

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import androidx.annotation.RequiresApi

/** Turns music down while a direction is spoken, the way map apps do. */
@RequiresApi(Build.VERSION_CODES.O)
internal class Duck(context: Context) {
  private val audio = context.getSystemService(AudioManager::class.java)
  private val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
    .setAudioAttributes(
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()
    )
    .build()

  /** False during a call: talking over it helps nobody. */
  fun down(): Boolean {
    if (audio.mode != AudioManager.MODE_NORMAL) return false
    audio.requestAudioFocus(request)
    return true
  }

  fun up() {
    audio.abandonAudioFocusRequest(request)
  }
}
