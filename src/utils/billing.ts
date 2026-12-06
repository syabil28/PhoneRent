export function costFromDuration(hourlyRate: number, minutes: number): number {
  return Math.round((minutes / 60) * hourlyRate);
}

export function durationFromNominal(hourlyRate: number, amount: number): number {
  if (hourlyRate <= 0) return 0;
  return Math.round((amount / hourlyRate) * 60);
}

export function elapsedMinutes(startTime: number, now: number): number {
  return Math.max(0, (now - startTime) / 60000);
}

export function sessionElapsedMinutes(
  session: { status: string; accumulatedMinutes: number; currentPeriodStart: number | null },
  now: number
): number {
  if (session.status === 'active' && session.currentPeriodStart != null) {
    return session.accumulatedMinutes + elapsedMinutes(session.currentPeriodStart, now);
  }
  return session.accumulatedMinutes;
}

export function remainingMinutes(
  session: { status: string; accumulatedMinutes: number; currentPeriodStart: number | null; plannedMinutes: number | null },
  now: number
): number {
  const planned = session.plannedMinutes ?? 0;
  return planned - sessionElapsedMinutes(session, now);
}

export function estimatedEndTime(
  session: { status: string; accumulatedMinutes: number; currentPeriodStart: number | null; plannedMinutes: number | null },
  now: number
): number {
  return now + remainingMinutes(session, now) * 60000;
}

/** Durasi dan harga satu perangkat menurut cara input yang dipilih. */
export function quoteRental(
  hourlyRate: number,
  mode: 'duration' | 'nominal',
  minutes: number,
  amount: number
): { minutes: number; amount: number } {
  return mode === 'duration'
    ? { minutes, amount: costFromDuration(hourlyRate, minutes) }
    : { minutes: durationFromNominal(hourlyRate, amount), amount };
}

/**
 * Waktu jatuh tempo sewa yang sedang berjalan. Dihitung dari data tersimpan saja, jadi
 * hasilnya selalu sama persis untuk sesi yang sama.
 */
export function deadlineOf(session: {
  status: string;
  accumulatedMinutes: number;
  currentPeriodStart: number | null;
  plannedMinutes: number | null;
}): number | null {
  if (session.status !== 'active' || session.currentPeriodStart == null || session.plannedMinutes == null) {
    return null;
  }
  return Math.round(session.currentPeriodStart + (session.plannedMinutes - session.accumulatedMinutes) * 60000);
}

/**
 * Device swap: nominal (plannedAmount) never changes. The customer's agreed price is fixed.
 * What changes is how much time remains: the remaining minutes were bought at the current
 * rate, so their value is converted into minutes at the new device's rate.
 *
 * The remaining value is derived from remaining minutes, not from plannedAmount minus
 * elapsed × rateSnapshot: after an earlier swap, rateSnapshot no longer matches the rate
 * the earlier minutes were played at, so that subtraction would misprice them.
 */
export function swapDeviceMinutes(
  session: {
    status: string;
    accumulatedMinutes: number;
    currentPeriodStart: number | null;
    plannedMinutes: number | null;
    rateSnapshot: number;
  },
  newRate: number,
  now: number
): number {
  const planned = session.plannedMinutes ?? 0;
  const elapsed = Math.min(sessionElapsedMinutes(session, now), planned);
  if (newRate <= 0) return elapsed;
  const remaining = planned - elapsed;
  return elapsed + (remaining * session.rateSnapshot) / newRate;
}
