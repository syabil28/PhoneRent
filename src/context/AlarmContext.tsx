import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import { getRingingIds, silenceAlarms, syncAlarms } from '../alarm/alarmScheduler';
import { listActiveSessions } from '../db/sessions.repo';
import { listUnits } from '../db/units.repo';
import { subscribeDataVersion } from '../db/dataVersion';
import { getAlarmSettings } from '../settings/alarmSettings';
import { deadlineOf } from '../utils/billing';
import { subscribeTick } from '../utils/ticker';
import type { RentalSession, Unit } from '../types/models';

export interface RingingAlarm {
  sessionId: number;
  unitName: string;
  customerName: string;
}

interface AlarmContextValue {
  ringingAlarms: RingingAlarm[];
  dismissAlarm: (sessionId: number) => void;
  /** Menyamakan ulang jadwal alarm, misalnya setelah nada atau volume diganti. */
  resync: () => void;
}

const AlarmContext = createContext<AlarmContextValue>({
  ringingAlarms: [],
  dismissAlarm: () => {},
  resync: () => {},
});

export function useAlarms() {
  return useContext(AlarmContext);
}

function sameAlarms(a: RingingAlarm[], b: RingingAlarm[]) {
  return (
    a.length === b.length &&
    a.every((x, i) => x.sessionId === b[i].sessionId && x.unitName === b[i].unitName && x.customerName === b[i].customerName)
  );
}

export function AlarmProvider({ children }: { children: ReactNode }) {
  const [ringingAlarms, setRingingAlarms] = useState<RingingAlarm[]>([]);
  // Cuplikan data terakhir, supaya pengecekan tiap detik tidak menyentuh database.
  const snapshotRef = useRef<{ active: RentalSession[]; unitsById: Record<number, Unit> }>({
    active: [],
    unitsById: {},
  });
  // Jatuh tempo yang sudah pernah disamakan ulang, supaya tidak diulang tiap detik.
  const resyncedRef = useRef<Set<string>>(new Set());
  // Hasil pemuatan lama yang selesai belakangan tidak boleh menimpa yang lebih baru.
  const requestRef = useRef(0);

  const updateBanner = useCallback(() => {
    const ringing = new Set(getRingingIds());
    const { active, unitsById } = snapshotRef.current;
    const next = active
      .filter((s) => ringing.has(s.id))
      .map((s) => ({
        sessionId: s.id,
        unitName: unitsById[s.unitId]?.name ?? `Unit #${s.unitId}`,
        customerName: s.customerName,
      }));
    setRingingAlarms((prev) => (sameAlarms(prev, next) ? prev : next));
  }, []);

  const resync = useCallback(async () => {
    const request = ++requestRef.current;
    try {
      const [active, units, settings] = await Promise.all([listActiveSessions(), listUnits(), getAlarmSettings()]);
      if (request !== requestRef.current) return;
      const unitsById = Object.fromEntries(units.map((u) => [u.id, u]));
      snapshotRef.current = { active, unitsById };
      syncAlarms(active, unitsById, settings);
      updateBanner();
    } catch (e) {
      console.warn('alarm resync failed (non-fatal):', e);
    }
  }, [updateBanner]);

  useEffect(() => {
    resync();
    const unsubscribe = subscribeDataVersion(() => resync());
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') resync();
    });
    return () => {
      unsubscribe();
      appState.remove();
    };
  }, [resync]);

  useEffect(
    () =>
      subscribeTick((now) => {
        let expired = false;
        let missed = false;
        for (const session of snapshotRef.current.active) {
          const at = deadlineOf(session);
          if (at == null || at > now) continue;
          expired = true;
          // Jaring pengaman: jatuh tempo yang belum terlihat disamakan ulang sekali.
          const key = `${session.id}:${at}`;
          if (now - at >= 2000 && !resyncedRef.current.has(key)) {
            resyncedRef.current.add(key);
            missed = true;
          }
        }
        if (missed) resync();
        else if (expired) updateBanner();
      }),
    [resync, updateBanner]
  );

  const dismissAlarm = useCallback(
    (sessionId: number) => {
      silenceAlarms([sessionId]);
      updateBanner();
    },
    [updateBanner]
  );

  const value = useMemo(() => ({ ringingAlarms, dismissAlarm, resync }), [ringingAlarms, dismissAlarm, resync]);

  return <AlarmContext.Provider value={value}>{children}</AlarmContext.Provider>;
}
