import { requireNativeModule } from 'expo';

export interface AlarmStatus {
  exactAllowed: boolean;
  notificationsEnabled: boolean;
  alarmVolume: number;
}

interface PhoneRentAlarmModule {
  sync(alarmsJson: string, soundJson: string): void;
  silence(ids: number[]): void;
  getRingingIds(): number[];
  scheduleTest(delayMs: number, soundJson: string): void;
  preview(soundJson: string): void;
  getStatus(): AlarmStatus;
}

export default requireNativeModule<PhoneRentAlarmModule>('PhoneRentAlarm');
