package expo.modules.phonerentalarm

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.net.Uri
import android.os.PowerManager
import android.util.Log

/** Pemutar nada alarm, dipakai bersama oleh alarm sungguhan dan pratinjau di pengaturan. */
object AlarmPlayer {
  val attributes: AudioAttributes = AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_ALARM)
    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
    .build()

  private fun bundled(context: Context, soundId: String): Uri {
    val res = when (soundId) {
      "bell" -> R.raw.pr_bell
      "siren" -> R.raw.pr_siren
      else -> R.raw.pr_beep
    }
    return Uri.parse("android.resource://${context.packageName}/$res")
  }

  fun create(context: Context, sound: SoundConfig, looping: Boolean): MediaPlayer? {
    val chosen = if (sound.soundId == "custom" && sound.uri != null) Uri.parse(sound.uri)
    else bundled(context, sound.soundId)
    // Kalau file pilihan rusak atau terhapus, alarm tetap harus bunyi.
    return open(context, chosen, sound.volume, looping)
      ?: open(context, bundled(context, "siren"), sound.volume, looping)
  }

  private fun open(context: Context, uri: Uri, volume: Float, looping: Boolean): MediaPlayer? {
    val player = MediaPlayer()
    return try {
      player.setAudioAttributes(attributes)
      player.setDataSource(context, uri)
      player.isLooping = looping
      player.setVolume(volume, volume)
      player.setWakeMode(context.applicationContext, PowerManager.PARTIAL_WAKE_LOCK)
      player.prepare()
      player.start()
      player
    } catch (e: Exception) {
      Log.w("PhoneRentAlarm", "Nada tidak bisa diputar: $uri", e)
      player.release()
      null
    }
  }
}
