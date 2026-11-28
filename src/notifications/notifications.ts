import notifee, {
  AlarmType,
  AndroidCategory,
  AndroidImportance,
  AndroidVisibility,
  EventType,
  TriggerType,
  type Notification,
} from '@notifee/react-native';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { ALARM_SOUNDS } from '../audio/alarmSounds';
import { getAlarmSettings } from '../settings/alarmSettings';
import type { AlarmSettings, AlarmSoundId } from '../settings/alarmSettings';
import type { RentalSession } from '../types/models';
import { estimatedEndTime } from '../utils/billing';
import { navigationRef } from '../navigation/RootNavigator';
import { STOP_ALARM_ACTION_ID } from './backgroundEvents';

export function setupNotificationTapHandler(): () => void {
  return notifee.onForegroundEvent(({ type, detail }) => {
    if (type === EventType.ACTION_PRESS && detail.pressAction?.id === STOP_ALARM_ACTION_ID) {
      if (detail.notification?.id) notifee.cancelNotification(detail.notification.id);
      return;
    }
    if (type === EventType.PRESS && navigationRef.isReady()) {
      navigationRef.resetRoot({ index: 0, routes: [{ name: 'Home' }] });
    }
  });
}

// Bunyi saat aplikasi ditutup datang dari sistem Android lewat channel di bawah, bukan dari
// kode JavaScript yang ikut mati bersama aplikasi. Selama aplikasi terbuka, AlarmContext
// membatalkan notifikasinya dan memutar alarm sendiri, jadi bunyinya tidak dobel.
// Suara channel Android tidak bisa diubah setelah dibuat, karena itu satu channel per nada.
type BundledSoundId = Exclude<AlarmSoundId, 'custom'>;

function channelIdFor(soundId: BundledSoundId): string {
  return `rental-alarm-${soundId}-v1`;
}

// Nada custom disimpan di folder privat aplikasi yang tidak bisa dibaca sistem,
// jadi alarm latar belakangnya memakai sirene.
function backgroundSoundId(settings: AlarmSettings): BundledSoundId {
  return settings.soundId === 'custom' ? 'siren' : settings.soundId;
}

const SESSION_PREFIX = 'session-';

let setupDone = false;

export async function setupNotifications(): Promise<void> {
  if (setupDone) return;
  try {
    if (Platform.OS === 'android') {
      // Buang jadwal tanpa bunyi peninggalan versi lama sebelum channel-nya dihapus.
      await Notifications.cancelAllScheduledNotificationsAsync();
      for (const sound of ALARM_SOUNDS) {
        const id = sound.id as BundledSoundId;
        await Notifications.setNotificationChannelAsync(channelIdFor(id), {
          name: `Alarm Sewa (${sound.label})`,
          importance: Notifications.AndroidImportance.MAX,
          sound: sound.fileName,
          // Mengikuti volume alarm HP, bukan volume notifikasi yang sering dikecilkan.
          audioAttributes: {
            usage: Notifications.AndroidAudioUsage.ALARM,
            contentType: Notifications.AndroidAudioContentType.SONIFICATION,
          },
          enableVibrate: true,
          vibrationPattern: [0, 500, 500, 500],
          lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        });
        await Notifications.deleteNotificationChannelAsync(`alarm-${sound.id}`);
      }
      await Notifications.deleteNotificationChannelAsync('alarm-silent');
    }
    await Notifications.requestPermissionsAsync();
    setupDone = true;
  } catch (e) {
    console.warn('setupNotifications failed (non-fatal):', e);
  }
}

export async function getNotificationPermissionGranted(): Promise<boolean> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status === 'granted';
  } catch {
    return false;
  }
}

function notificationIdFor(sessionId: number): string {
  return `${SESSION_PREFIX}${sessionId}`;
}

// Semua perubahan jadwal diantrekan, supaya pembatalan dan pembuatan dari dua pemanggil
// tidak saling menyalip.
let queue: Promise<void> = Promise.resolve();

function enqueue(label: string, task: () => Promise<void>): Promise<void> {
  queue = queue.then(task).catch((e) => console.warn(`${label} failed (non-fatal):`, e));
  return queue;
}

async function createAlarmTrigger(
  notification: Notification & { id: string },
  timestamp: number,
  settings: AlarmSettings
): Promise<void> {
  await notifee.createTriggerNotification(
    {
      ...notification,
      android: {
        channelId: channelIdFor(backgroundSoundId(settings)),
        category: AndroidCategory.ALARM,
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
        // Bunyi diulang terus sampai notifikasinya ditanggapi.
        loopSound: true,
        pressAction: { id: 'default' },
        actions: [{ title: 'Matikan', pressAction: { id: STOP_ALARM_ACTION_ID } }],
      },
    },
    {
      type: TriggerType.TIMESTAMP,
      timestamp,
      // Jenis alarm jam: tetap tepat waktu saat HP dalam mode hemat daya.
      alarmManager: { type: AlarmType.SET_ALARM_CLOCK },
    }
  );
}

async function applySessionAlarm(
  session: RentalSession,
  unitName: string,
  settings: AlarmSettings
): Promise<void> {
  const id = notificationIdFor(session.id);

  if (session.status !== 'active' || session.plannedMinutes == null) {
    await notifee.cancelNotification(id);
    return;
  }

  const endTime = estimatedEndTime(session, Date.now());
  // Sudah lewat waktu: biarkan alarm yang mungkin sedang berbunyi.
  if (endTime <= Date.now()) return;

  await notifee.cancelNotification(id);
  await createAlarmTrigger(
    { id, title: `${unitName}, ${session.customerName}`, body: 'Waktu sewa sudah berakhir' },
    endTime,
    settings
  );
}

export async function scheduleSessionAlarm(
  session: RentalSession,
  unitName: string,
  settings: AlarmSettings
): Promise<void> {
  await setupNotifications();
  await enqueue('scheduleSessionAlarm', () => applySessionAlarm(session, unitName, settings));
}

/**
 * Menyamakan jadwal alarm sistem dengan daftar sewa yang sedang berjalan: semua sewa aktif
 * dijadwalkan, dan alarm milik sewa yang sudah dijeda, selesai, atau dihapus dibuang.
 */
export async function syncSessionAlarms(
  activeSessions: RentalSession[],
  unitNameById: Record<number, string>
): Promise<void> {
  await setupNotifications();
  await enqueue('syncSessionAlarms', async () => {
    const settings = await getAlarmSettings();
    const wanted = new Set(activeSessions.map((s) => notificationIdFor(s.id)));

    const [scheduled, displayed] = await Promise.all([
      notifee.getTriggerNotificationIds(),
      notifee.getDisplayedNotifications(),
    ]);
    const existing = new Set([...scheduled, ...displayed.map((d) => d.id ?? '')]);
    for (const id of existing) {
      if (id.startsWith(SESSION_PREFIX) && !wanted.has(id)) await notifee.cancelNotification(id);
    }

    for (const session of activeSessions) {
      await applySessionAlarm(session, unitNameById[session.unitId] ?? 'Unit', settings);
    }
  });
}

export async function scheduleTestAlarm(settings: AlarmSettings): Promise<void> {
  await setupNotifications();
  await enqueue('scheduleTestAlarm', () =>
    createAlarmTrigger(
      {
        id: 'test-alarm',
        title: 'Tes Alarm',
        body: 'Kalau alarm ini berbunyi saat aplikasi ditutup, alarm latar belakang berfungsi.',
      },
      Date.now() + 15_000,
      settings
    )
  );
}

export async function cancelSessionAlarm(sessionId: number): Promise<void> {
  await enqueue('cancelSessionAlarm', () => notifee.cancelNotification(notificationIdFor(sessionId)));
}

export async function rescheduleAlarms(
  sessions: RentalSession[],
  unitNameById: Record<number, string>,
  settings: AlarmSettings
): Promise<void> {
  for (const session of sessions) {
    await scheduleSessionAlarm(session, unitNameById[session.unitId] ?? 'Unit', settings);
  }
}
