import notifee, { EventType } from '@notifee/react-native';

export const STOP_ALARM_ACTION_ID = 'stop-alarm';

// Harus didaftarkan di luar komponen React: saat aplikasi ditutup, tombol "Matikan"
// pada notifikasi dijalankan tanpa ada layar yang terpasang.
notifee.onBackgroundEvent(async ({ type, detail }) => {
  if (type !== EventType.ACTION_PRESS || detail.pressAction?.id !== STOP_ALARM_ACTION_ID) return;
  if (detail.notification?.id) await notifee.cancelNotification(detail.notification.id);
});
