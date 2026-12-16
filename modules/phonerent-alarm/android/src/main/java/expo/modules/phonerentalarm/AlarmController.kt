package expo.modules.phonerentalarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build

object AlarmController {
  const val EXTRA_ID = "alarmId"
  const val TEST_ID = -1

  // Toleransi pengantaran: alarm yang datang sedikit lebih awal tetap dianggap jatuh tempo.
  private const val EARLY_TOLERANCE_MS = 1500L

  /**
   * Menyamakan seluruh jadwal dengan daftar sewa yang sedang berjalan. Aman dipanggil
   * berulang kali: yang hilang dibatalkan, yang belum jatuh tempo dijadwalkan, dan yang
   * sudah lewat tetapi belum dimatikan langsung dibunyikan.
   */
  @Synchronized
  fun sync(context: Context, alarmsJson: String, soundJson: String) {
    val incoming = AlarmStore.parseAlarms(alarmsJson)
    val previous = AlarmStore.alarms(context)
    val test = previous.filter { it.id == TEST_ID }
    AlarmStore.saveSound(context, soundJson)
    AlarmStore.saveAlarms(context, incoming + test)

    val keep = incoming.map { it.id }.toSet()
    previous.filter { it.id != TEST_ID && it.id !in keep }.forEach {
      cancelPending(context, it.id)
      AlarmStore.clearAcknowledged(context, it.id)
      AlarmService.remove(it.id)
    }

    val now = System.currentTimeMillis()
    for (alarm in incoming) {
      when {
        AlarmStore.isAcknowledged(context, alarm) -> {
          cancelPending(context, alarm.id)
          AlarmService.remove(alarm.id)
        }
        alarm.at > now -> {
          // Durasi ditambah saat berbunyi: hentikan, lalu jadwalkan untuk waktu barunya.
          AlarmService.remove(alarm.id)
          schedule(context, alarm)
        }
        else -> AlarmService.ring(context, alarm.id)
      }
    }
    AlarmService.reload()
  }

  @Synchronized
  fun silence(context: Context, ids: List<Int>) {
    ids.forEach { id ->
      AlarmStore.find(context, id)?.let { AlarmStore.acknowledge(context, it) }
      cancelPending(context, id)
      AlarmService.remove(id)
    }
  }

  @Synchronized
  fun scheduleTest(context: Context, delayMs: Long, soundJson: String) {
    AlarmStore.saveSound(context, soundJson)
    val alarm = Alarm(
      TEST_ID,
      System.currentTimeMillis() + delayMs,
      "Tes Alarm",
      "Alarm latar belakang berfungsi. Ketuk Matikan."
    )
    AlarmStore.saveAlarms(context, AlarmStore.alarms(context).filter { it.id != TEST_ID } + alarm)
    AlarmStore.clearAcknowledged(context, TEST_ID)
    schedule(context, alarm)
  }

  /** Dipanggil saat AlarmManager mengantarkan alarm. */
  @Synchronized
  fun onAlarm(context: Context, id: Int) {
    val alarm = AlarmStore.find(context, id) ?: return
    if (AlarmStore.isAcknowledged(context, alarm)) return
    if (alarm.at > System.currentTimeMillis() + EARLY_TOLERANCE_MS) return
    AlarmService.ring(context, id)
  }

  /** Jadwal AlarmManager hilang saat HP dinyalakan ulang atau aplikasi diperbarui. */
  @Synchronized
  fun restore(context: Context) {
    val soon = System.currentTimeMillis() + 2000
    AlarmStore.alarms(context)
      .filter { it.id != TEST_ID && !AlarmStore.isAcknowledged(context, it) }
      .forEach { schedule(context, it, maxOf(it.at, soon)) }
  }

  fun canScheduleExact(context: Context): Boolean {
    val manager = context.getSystemService(AlarmManager::class.java)
    return Build.VERSION.SDK_INT < Build.VERSION_CODES.S || manager.canScheduleExactAlarms()
  }

  private fun schedule(context: Context, alarm: Alarm, triggerAt: Long = alarm.at) {
    val manager = context.getSystemService(AlarmManager::class.java)
    val fire = pendingFor(context, alarm.id)
    if (canScheduleExact(context)) {
      // Alarm jam: diantar tepat waktu walau HP dalam mode hemat daya.
      manager.setAlarmClock(AlarmManager.AlarmClockInfo(triggerAt, openAppIntent(context)), fire)
    } else {
      manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, fire)
    }
  }

  private fun cancelPending(context: Context, id: Int) {
    context.getSystemService(AlarmManager::class.java).cancel(pendingFor(context, id))
  }

  private fun pendingFor(context: Context, id: Int): PendingIntent {
    val intent = Intent(context, AlarmReceiver::class.java)
      .setData(Uri.parse("phonerent://alarm/$id"))
      .putExtra(EXTRA_ID, id)
    return PendingIntent.getBroadcast(
      context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  fun openAppIntent(context: Context): PendingIntent {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
    return PendingIntent.getActivity(
      context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }
}
