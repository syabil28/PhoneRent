import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import AppPressable from './AppPressable';

interface DateRangeCalendarModalProps {
  visible: boolean;
  startDate: Date;
  endDate: Date;
  onClose: () => void;
  onApply: (start: Date, end: Date) => void;
}

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTHS_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function startOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function endOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(23, 59, 59, 999);
  return copy;
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function formatShortDate(d: Date): string {
  return `${d.getDate()} ${MONTHS_SHORT_ID[d.getMonth()]} ${d.getFullYear()}`;
}

export default function DateRangeCalendarModal({
  visible,
  startDate,
  endDate,
  onClose,
  onApply,
}: DateRangeCalendarModalProps) {
  const [viewYear, setViewYear] = useState(startDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(startDate.getMonth());
  const [draftStart, setDraftStart] = useState<Date>(() => startOfDay(startDate));
  const [draftEnd, setDraftEnd] = useState<Date | null>(() => startOfDay(endDate));

  useEffect(() => {
    if (visible) {
      const s = startOfDay(startDate);
      const e = startOfDay(endDate);
      setDraftStart(s);
      setDraftEnd(e);
      setViewYear(e.getFullYear());
      setViewMonth(e.getMonth());
    }
  }, [visible, startDate, endDate]);

  const cells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const leadingBlanks = (first.getDay() + 6) % 7; // Senin = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const list: (Date | null)[] = [];
    for (let i = 0; i < leadingBlanks; i++) list.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      list.push(new Date(viewYear, viewMonth, day));
    }
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [viewYear, viewMonth]);

  function prevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function handleDayPress(day: Date) {
    const clicked = startOfDay(day);
    if (draftEnd != null) {
      // Mulai pemilihan rentang baru.
      setDraftStart(clicked);
      setDraftEnd(null);
      return;
    }
    if (clicked.getTime() < draftStart.getTime()) {
      setDraftEnd(draftStart);
      setDraftStart(clicked);
    } else {
      setDraftEnd(clicked);
    }
  }

  function handleApply() {
    const finalStart = startOfDay(draftStart);
    const finalEnd = endOfDay(draftEnd ?? draftStart);
    onApply(finalStart, finalEnd);
  }

  const effectiveEnd = draftEnd ?? draftStart;
  const startMs = draftStart.getTime();
  const endMs = effectiveEnd.getTime();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.card}>
          <Text style={styles.title}>Pilih Rentang Tanggal</Text>
          <Text style={styles.subtitle}>
            {formatShortDate(draftStart)}
            {draftEnd && !isSameDay(draftStart, draftEnd) ? ` – ${formatShortDate(draftEnd)}` : ''}
          </Text>

          <View style={styles.monthBar}>
            <AppPressable style={styles.monthNavBtn} onPress={prevMonth} accessibilityLabel="Bulan sebelumnya">
              <Text style={styles.monthNavText}>‹</Text>
            </AppPressable>
            <Text style={styles.monthTitle}>
              {MONTHS_ID[viewMonth]} {viewYear}
            </Text>
            <AppPressable style={styles.monthNavBtn} onPress={nextMonth} accessibilityLabel="Bulan berikutnya">
              <Text style={styles.monthNavText}>›</Text>
            </AppPressable>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAYS.map((w) => (
              <Text key={w} style={styles.weekLabel}>
                {w}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {cells.map((day, idx) => {
              if (!day) {
                return <View key={`blank-${idx}`} style={styles.dayCell} />;
              }
              const ms = day.getTime();
              const isEdge = isSameDay(day, draftStart) || isSameDay(day, effectiveEnd);
              const isBetween = ms > startMs && ms < endMs;
              return (
                <AppPressable
                  key={ms}
                  style={[styles.dayCell, isBetween && styles.dayBetween, isEdge && styles.dayEdge]}
                  onPress={() => handleDayPress(day)}
                >
                  <Text style={[styles.dayText, isBetween && styles.dayTextBetween, isEdge && styles.dayTextEdge]}>
                    {day.getDate()}
                  </Text>
                </AppPressable>
              );
            })}
          </View>

          <Text style={styles.hint}>Ketuk tanggal awal, lalu ketuk tanggal akhir.</Text>

          <View style={styles.actions}>
            <AppPressable style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelText}>Batal</Text>
            </AppPressable>
            <AppPressable style={styles.applyBtn} onPress={handleApply}>
              <Text style={styles.applyText}>Terapkan</Text>
            </AppPressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.72)',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: 18,
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: colors.text,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
    marginTop: 4,
    marginBottom: 14,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  monthNavBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthNavText: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
    lineHeight: 22,
  },
  monthTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekLabel: {
    width: '14.285%',
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: colors.textDim,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.285%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    marginVertical: 1,
  },
  dayBetween: {
    backgroundColor: colors.primaryBg,
    borderRadius: 6,
  },
  dayEdge: {
    backgroundColor: colors.primary,
    borderRadius: 10,
  },
  dayText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  dayTextBetween: {
    color: colors.primary,
    fontWeight: '700',
  },
  dayTextEdge: {
    color: colors.onPrimary,
    fontWeight: '800',
  },
  hint: {
    fontSize: 12,
    color: colors.textDim,
    textAlign: 'center',
    marginTop: 12,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  cancelBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textDim,
  },
  applyBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.onPrimary,
  },
});
