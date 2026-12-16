package expo.modules.phonerentalarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/** Layanan latar depan yang membunyikan alarm sampai dimatikan. */
class AlarmService : Service() {
  private var player: MediaPlayer? = null
  private var playing: SoundConfig? = null
  private var focusRequest: AudioFocusRequest? = null
  private var foreground = false

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    instance = this
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // intent kosong berarti sistem menghidupkan ulang layanan yang sempat dimatikan.
    if (intent == null) {
      val now = System.currentTimeMillis()
      AlarmStore.alarms(this)
        .filter { it.at <= now && !AlarmStore.isAcknowledged(this, it) }
        .forEach { ringing.add(it.id) }
    }
    // startForeground wajib dipanggil walau alarmnya keburu dimatikan.
    ServiceCompat.startForeground(
      this, NOTIFICATION_ID, buildNotification(),
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK else 0
    )
    foreground = true
    refresh()
    return START_STICKY
  }

  private fun refresh() {
    // Sebelum startForeground dipanggil, layanan tidak boleh dihentikan.
    if (!foreground) return
    if (ringing.isEmpty()) {
      foreground = false
      stopSound()
      ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
      stopSelf()
      return
    }
    getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, buildNotification())
    startSound()
  }

  private fun startSound() {
    val sound = AlarmStore.sound(this)
    if (player != null && playing == sound) return
    stopSound()
    requestFocus()
    player = AlarmPlayer.create(this, sound, true)
    playing = sound
    val vibrator = getSystemService(Vibrator::class.java)
    val pattern = longArrayOf(0, 600, 600)
    @Suppress("DEPRECATION")
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      vibrator?.vibrate(VibrationEffect.createWaveform(pattern, 0), AlarmPlayer.attributes)
    } else {
      vibrator?.vibrate(pattern, 0, AlarmPlayer.attributes)
    }
  }

  private fun stopSound() {
    player?.release()
    player = null
    playing = null
    getSystemService(Vibrator::class.java)?.cancel()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      focusRequest?.let { getSystemService(AudioManager::class.java).abandonAudioFocusRequest(it) }
    }
    focusRequest = null
  }

  private fun requestFocus() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
      .setAudioAttributes(AlarmPlayer.attributes)
      .build()
    getSystemService(AudioManager::class.java).requestAudioFocus(request)
    focusRequest = request
  }

  private fun buildNotification(): Notification {
    ensureChannel(this, CHANNEL_ID, "Alarm sewa berbunyi", false)
    val alarms = AlarmStore.alarms(this).filter { it.id in ringing }
    val title = when (alarms.size) {
      0 -> "Alarm sewa"
      1 -> alarms[0].title
      else -> "${alarms.size} sewa sudah habis"
    }
    val body = if (alarms.size == 1) alarms[0].body else alarms.joinToString("; ") { it.title }
    val stop = stopIntent(this)
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(R.drawable.pr_ic_alarm)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setCategory(NotificationCompat.CATEGORY_ALARM)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .setOngoing(true)
      .setContentIntent(AlarmController.openAppIntent(this))
      .setDeleteIntent(stop)
      .addAction(0, "Matikan", stop)
      .build()
  }

  override fun onDestroy() {
    stopSound()
    instance = null
    super.onDestroy()
  }

  companion object {
    private const val CHANNEL_ID = "pr_alarm_ringing_v1"
    private const val FALLBACK_CHANNEL_ID = "pr_alarm_fallback_v1"
    private const val NOTIFICATION_ID = 4711
    private const val FALLBACK_NOTIFICATION_ID = 4712

    private val ringing: MutableSet<Int> = java.util.concurrent.CopyOnWriteArraySet()
    private val main = Handler(Looper.getMainLooper())

    @Volatile private var instance: AlarmService? = null

    fun ringingIds(): List<Int> = ringing.toList()

    fun ring(context: Context, id: Int) {
      if (id in ringing && instance != null) return
      ringing.add(id)
      try {
        ContextCompat.startForegroundService(context, Intent(context, AlarmService::class.java))
      } catch (e: Exception) {
        // Sistem menolak layanan latar depan: pakai notifikasi alarm biasa sebagai cadangan.
        Log.e("PhoneRentAlarm", "Layanan alarm ditolak", e)
        ringing.remove(id)
        showFallback(context, id)
      }
    }

    fun remove(id: Int) {
      if (ringing.remove(id)) reload()
    }

    fun reload() {
      main.post { instance?.refresh() }
    }

    private fun stopIntent(context: Context): PendingIntent = PendingIntent.getBroadcast(
      context, 0, Intent(context, AlarmStopReceiver::class.java),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    private fun ensureChannel(context: Context, id: String, name: String, withSound: Boolean) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val channel = NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH)
      if (withSound) {
        channel.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), AlarmPlayer.attributes)
        channel.enableVibration(true)
      } else {
        // Bunyi dan getar diputar oleh layanan, supaya nadanya persis pilihan pengguna.
        channel.setSound(null, null)
        channel.enableVibration(false)
      }
      context.getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }

    private fun showFallback(context: Context, id: Int) {
      val alarm = AlarmStore.find(context, id) ?: return
      ensureChannel(context, FALLBACK_CHANNEL_ID, "Alarm sewa (cadangan)", true)
      val notification = NotificationCompat.Builder(context, FALLBACK_CHANNEL_ID)
        .setSmallIcon(R.drawable.pr_ic_alarm)
        .setContentTitle(alarm.title)
        .setContentText(alarm.body)
        .setCategory(NotificationCompat.CATEGORY_ALARM)
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setContentIntent(AlarmController.openAppIntent(context))
        .setAutoCancel(true)
        .build()
      notification.flags = notification.flags or Notification.FLAG_INSISTENT
      runCatching {
        context.getSystemService(NotificationManager::class.java)
          .notify(FALLBACK_NOTIFICATION_ID, notification)
      }
    }
  }
}
