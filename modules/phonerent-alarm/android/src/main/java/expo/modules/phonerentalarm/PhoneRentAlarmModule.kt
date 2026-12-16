package expo.modules.phonerentalarm

import android.app.NotificationManager
import android.content.Context
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Handler
import android.os.Looper
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PhoneRentAlarmModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  private val main = Handler(Looper.getMainLooper())
  private var preview: MediaPlayer? = null
  private val endPreview = Runnable { releasePreview() }

  override fun definition() = ModuleDefinition {
    Name("PhoneRentAlarm")

    OnCreate { removeLegacyChannels() }

    Function("sync") { alarmsJson: String, soundJson: String ->
      AlarmController.sync(context, alarmsJson, soundJson)
    }

    Function("silence") { ids: List<Int> -> AlarmController.silence(context, ids) }

    Function("getRingingIds") { AlarmService.ringingIds() }

    Function("scheduleTest") { delayMs: Double, soundJson: String ->
      AlarmController.scheduleTest(context, delayMs.toLong(), soundJson)
    }

    Function("preview") { soundJson: String ->
      val sound = AlarmStore.parseSound(soundJson)
      val app = context
      main.post {
        releasePreview()
        preview = AlarmPlayer.create(app, sound, false)
        main.postDelayed(endPreview, 4000)
      }
      Unit
    }

    Function("getStatus") {
      val audio = context.getSystemService(AudioManager::class.java)
      mapOf(
        "exactAllowed" to AlarmController.canScheduleExact(context),
        "notificationsEnabled" to NotificationManagerCompat.from(context).areNotificationsEnabled(),
        "alarmVolume" to audio.getStreamVolume(AudioManager.STREAM_ALARM)
      )
    }

    OnDestroy { main.post { releasePreview() } }
  }

  private fun releasePreview() {
    main.removeCallbacks(endPreview)
    preview?.release()
    preview = null
  }

  /** Channel peninggalan versi sebelumnya, supaya daftar di pengaturan HP tidak membingungkan. */
  private fun removeLegacyChannels() {
    val context = appContext.reactContext ?: return
    val manager = context.getSystemService(NotificationManager::class.java)
    if (android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.O) return
    listOf(
      "phonerent-background", "alarm-silent", "alarm-beep", "alarm-bell", "alarm-siren",
      "rental-alarm-beep-v1", "rental-alarm-bell-v1", "rental-alarm-siren-v1"
    ).forEach { runCatching { manager.deleteNotificationChannel(it) } }
  }
}
