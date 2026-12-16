import { PermissionsAndroid, Platform } from 'react-native';
import PhoneRentAlarm from '../../modules/phonerent-alarm';
import type { AlarmStatus } from '../../modules/phonerent-alarm';
import type { AlarmSettings } from '../settings/alarmSettings';
import type { RentalSession, Unit } from '../types/models';
import { deadlineOf } from '../utils/billing';

/**
 * Jembatan ke alarm native. Seluruh bunyi, baik saat aplikasi terbuka maupun tertutup,
 * diputar oleh layanan native memakai nada dan volume yang sama.
 */

function soundPayload(settings: AlarmSettings): string {
  return JSON.stringify({
    soundId: settings.soundId,
    uri: settings.soundId === 'custom' ? settings.customSoundUri : null,
    volume: settings.volume,
  });
}

export function syncAlarms(
  activeSessions: RentalSession[],
  unitsById: Record<number, Unit>,
  settings: AlarmSettings
): void {
  const alarms = activeSessions.flatMap((session) => {
    const at = deadlineOf(session);
    if (at == null) return [];
    const unitName = unitsById[session.unitId]?.name ?? 'Unit';
    return [{ id: session.id, at, title: `${unitName}, ${session.customerName}`, body: 'Waktu sewa sudah berakhir' }];
  });
  PhoneRentAlarm.sync(JSON.stringify(alarms), soundPayload(settings));
}

export function getRingingIds(): number[] {
  return PhoneRentAlarm.getRingingIds();
}

export function silenceAlarms(sessionIds: number[]): void {
  PhoneRentAlarm.silence(sessionIds);
}

export function previewAlarm(settings: AlarmSettings): void {
  PhoneRentAlarm.preview(soundPayload(settings));
}

export function scheduleTestAlarm(settings: AlarmSettings, delaySeconds: number): void {
  PhoneRentAlarm.scheduleTest(delaySeconds * 1000, soundPayload(settings));
}

export function getAlarmStatus(): AlarmStatus {
  return PhoneRentAlarm.getStatus();
}

export async function requestNotificationPermission(): Promise<void> {
  // Izin notifikasi baru diminta sejak Android 13.
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return;
  try {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  } catch (e) {
    console.warn('requestNotificationPermission failed (non-fatal):', e);
  }
}
