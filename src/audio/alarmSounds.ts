import type { AlarmSoundId } from '../settings/alarmSettings';

export interface AlarmSoundOption {
  id: Exclude<AlarmSoundId, 'custom'>;
  label: string;
}

// Berkas suaranya ada di modules/phonerent-alarm/android/src/main/res/raw.
export const ALARM_SOUNDS: AlarmSoundOption[] = [
  { id: 'beep', label: 'Beep' },
  { id: 'bell', label: 'Bel' },
  { id: 'siren', label: 'Sirene' },
];
