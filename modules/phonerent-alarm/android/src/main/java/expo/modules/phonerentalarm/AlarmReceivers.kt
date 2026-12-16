package expo.modules.phonerentalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

// Semua pekerjaan diselesaikan di dalam onReceive. Pekerjaan yang ditunda ke thread lain
// bisa tertahan sampai aplikasi dibuka karena prosesnya keburu dibekukan Android.

class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    AlarmController.onAlarm(context, intent.getIntExtra(AlarmController.EXTRA_ID, 0))
  }
}

class AlarmStopReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    AlarmController.silence(context, AlarmService.ringingIds())
  }
}

class AlarmRestoreReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    AlarmController.restore(context)
  }
}
