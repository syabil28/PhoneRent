import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  countCompletedSessions,
  deleteAllCompletedSessions,
  deleteSession,
  getExtensionTotalsBySession,
  listCompletedSessions,
  listExtensions,
  listIncomeSessions,
} from '../db/sessions.repo';
import { listUnits } from '../db/units.repo';
import { subscribeDataVersion } from '../db/dataVersion';
import { formatDateTime, formatDuration, formatRupiah } from '../utils/format';
import { colors } from '../theme/colors';
import type { Extension, RentalSession, Unit } from '../types/models';
import AppPressable from '../components/AppPressable';
import ScreenState from '../components/ScreenState';
import RenameModal from '../components/RenameModal';
import DateRangeCalendarModal, { formatShortDate } from '../components/DateRangeCalendarModal';

type SubTab = 'income' | 'history';
type Period = 'today' | 'custom';

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfToday(): Date {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d;
}

const STATUS_LABEL: Record<string, string> = {
  booked: 'Dipesan',
  active: 'Berjalan',
  paused: 'Dijeda',
  completed: 'Selesai',
};

type Entry =
  | { type: 'session'; key: string; at: number; amount: number; session: RentalSession }
  | { type: 'extension'; key: string; at: number; amount: number; extension: Extension };

export default function FinanceScreen() {
  const [subTab, setSubTab] = useState<SubTab>('income');
  const [period, setPeriod] = useState<Period>('today');
  const [customStart, setCustomStart] = useState<Date>(() => startOfToday());
  const [customEnd, setCustomEnd] = useState<Date>(() => endOfToday());
  const [calendarOpen, setCalendarOpen] = useState(false);

  const [incomeSessions, setIncomeSessions] = useState<RentalSession[]>([]);
  const [incomeExtensions, setIncomeExtensions] = useState<Extension[]>([]);
  const [completedSessions, setCompletedSessions] = useState<RentalSession[]>([]);
  const [allExtensions, setAllExtensions] = useState<Extension[]>([]);
  const [hiddenCount, setHiddenCount] = useState(0);
  const [extensionTotals, setExtensionTotals] = useState<Record<number, number>>({});
  const [unitsById, setUnitsById] = useState<Record<number, Unit>>({});
  const [renaming, setRenaming] = useState<RentalSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    try {
      const since = period === 'today' ? startOfToday().getTime() : customStart.getTime();
      const until = period === 'today' ? endOfToday().getTime() : customEnd.getTime();
      const [income, periodExts, completed, exts, totals, units, totalCompleted] = await Promise.all([
        listIncomeSessions(since, until),
        listExtensions(since, 200, until),
        listCompletedSessions(),
        listExtensions(),
        getExtensionTotalsBySession(),
        listUnits(),
        countCompletedSessions(),
      ]);
      setIncomeSessions(income);
      setIncomeExtensions(periodExts);
      setCompletedSessions(completed);
      setAllExtensions(exts);
      setHiddenCount(Math.max(0, totalCompleted - completed.length));
      setExtensionTotals(totals);
      setUnitsById(Object.fromEntries(units.map((u) => [u.id, u])));
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [period, customStart, customEnd]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  useEffect(() => subscribeDataVersion(load), [load]);

  function handleDeleteOne(session: RentalSession) {
    Alert.alert('Hapus riwayat ini?', 'Transaksi ini akan dihapus permanen.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          await deleteSession(session.id);
          await load();
        },
      },
    ]);
  }

  function handleDeleteAll() {
    Alert.alert('Hapus semua riwayat?', 'Semua transaksi selesai akan dihapus permanen.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus Semua',
        style: 'destructive',
        onPress: async () => {
          await deleteAllCompletedSessions();
          await load();
        },
      },
    ]);
  }

  const incomeEntries: Entry[] = [
    ...incomeSessions.map((s): Entry => ({
      type: 'session',
      key: `s-${s.id}`,
      at: s.startTime,
      amount: (s.plannedAmount ?? 0) - (extensionTotals[s.id] ?? 0),
      session: s,
    })),
    ...incomeExtensions.map((e): Entry => ({
      type: 'extension',
      key: `e-${e.id}`,
      at: e.createdAt,
      amount: e.addedAmount,
      extension: e,
    })),
  ].sort((a, b) => b.at - a.at);

  const historyEntries: Entry[] = [
    ...completedSessions.map((s): Entry => ({
      type: 'session',
      key: `hs-${s.id}`,
      at: s.endTime ?? s.startTime,
      amount: (s.totalCost ?? s.plannedAmount ?? 0) - (extensionTotals[s.id] ?? 0),
      session: s,
    })),
    ...allExtensions.map((e): Entry => ({
      type: 'extension',
      key: `he-${e.id}`,
      at: e.createdAt,
      amount: e.addedAmount,
      extension: e,
    })),
  ].sort((a, b) => b.at - a.at);

  const totalIncome = incomeEntries.reduce((sum, e) => sum + e.amount, 0);
  const activeEntries = subTab === 'income' ? incomeEntries : historyEntries;

  const sameCustomDay =
    customStart.getFullYear() === customEnd.getFullYear() &&
    customStart.getMonth() === customEnd.getMonth() &&
    customStart.getDate() === customEnd.getDate();

  const rangeLabel =
    period === 'today'
      ? 'Hari ini'
      : sameCustomDay
        ? formatShortDate(customStart)
        : `${formatShortDate(customStart)} – ${formatShortDate(customEnd)}`;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>Keuangan</Text>
          <Text style={styles.subtitle}>Omzet & riwayat transaksi dalam satu tempat</Text>
        </View>
        {subTab === 'history' && completedSessions.length > 0 ? (
          <AppPressable style={styles.clearBtn} onPress={handleDeleteAll}>
            <Text style={styles.clearBtnText}>Hapus Semua</Text>
          </AppPressable>
        ) : null}
      </View>

      <View style={styles.segmentRow}>
        <AppPressable
          style={[styles.segmentBtn, subTab === 'income' && styles.segmentBtnActive]}
          onPress={() => setSubTab('income')}
        >
          <Text style={[styles.segmentText, subTab === 'income' && styles.segmentTextActive]}>Pemasukan</Text>
        </AppPressable>
        <AppPressable
          style={[styles.segmentBtn, subTab === 'history' && styles.segmentBtnActive]}
          onPress={() => setSubTab('history')}
        >
          <Text style={[styles.segmentText, subTab === 'history' && styles.segmentTextActive]}>Riwayat Selesai</Text>
        </AppPressable>
      </View>

      {subTab === 'income' ? (
        <>
          <View style={styles.periodRow}>
            <AppPressable
              style={[styles.periodTab, period === 'today' && styles.periodTabActive]}
              onPress={() => setPeriod('today')}
              accessibilityRole="tab"
              accessibilityState={{ selected: period === 'today' }}
            >
              <Text style={[styles.periodText, period === 'today' && styles.periodTextActive]}>Hari ini</Text>
            </AppPressable>
            <AppPressable
              style={[styles.periodTab, period === 'custom' && styles.periodTabActive]}
              onPress={() => {
                setPeriod('custom');
                setCalendarOpen(true);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: period === 'custom' }}
            >
              <Text style={[styles.periodText, period === 'custom' && styles.periodTextActive]}>Custom</Text>
            </AppPressable>
          </View>

          {period === 'custom' ? (
            <AppPressable style={styles.rangeBar} onPress={() => setCalendarOpen(true)}>
              <Text style={styles.rangeBarText}>{rangeLabel}</Text>
              <Text style={styles.rangeBarAction}>Ubah tanggal</Text>
            </AppPressable>
          ) : null}

          {!loadError ? (
            <View style={styles.totalBox}>
              <Text style={styles.totalLabel}>Total pemasukan ({rangeLabel})</Text>
              <Text style={styles.totalValue}>{loading ? '...' : formatRupiah(totalIncome)}</Text>
              <Text style={styles.totalCount}>
                {loading ? 'Menghitung transaksi' : `${incomeEntries.length} transaksi tercatat`}
              </Text>
            </View>
          ) : null}
        </>
      ) : null}

      <FlatList
        data={loading || loadError ? [] : activeEntries}
        keyExtractor={(entry) => entry.key}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          loading ? (
            <ScreenState title="Memuat transaksi" />
          ) : loadError ? (
            <ScreenState title="Transaksi tidak dapat dimuat" actionLabel="Coba lagi" onAction={load} />
          ) : subTab === 'income' ? (
            <ScreenState title="Belum ada uang masuk" message="Transaksi untuk rentang tanggal ini akan muncul di sini." />
          ) : (
            <ScreenState title="Belum ada riwayat" message="Sewa yang sudah selesai akan tersimpan di sini." />
          )
        }
        ListFooterComponent={
          subTab === 'history' && hiddenCount > 0 ? (
            <Text style={styles.footerNote}>
              Menampilkan transaksi terbaru. {hiddenCount} transaksi lama tidak ditampilkan agar layar tetap ringan.
            </Text>
          ) : null
        }
        renderItem={({ item: entry }) => {
          if (entry.type === 'extension') {
            const ext = entry.extension;
            const unit = unitsById[ext.unitId];
            return (
              <View style={styles.row}>
                <View style={styles.rowTop}>
                  <Text style={styles.customerName} numberOfLines={1}>
                    {ext.customerName}
                  </Text>
                  <Text style={styles.cost}>+{formatRupiah(entry.amount)}</Text>
                </View>
                <Text style={styles.detail}>
                  {unit ? unit.name : `Unit #${ext.unitId}`} · Tambah durasi {formatDuration(ext.addedMinutes)}
                </Text>
                <Text style={styles.detail}>{formatDateTime(ext.createdAt)}</Text>
              </View>
            );
          }

          const item = entry.session;
          const unit = unitsById[item.unitId];
          return (
            <View style={styles.row}>
              <View style={styles.rowTop}>
                <Text style={styles.customerName} numberOfLines={1}>
                  {item.customerName}
                </Text>
                <Text style={styles.cost}>+{formatRupiah(entry.amount)}</Text>
              </View>
              <Text style={styles.detail}>
                {unit ? unit.name : `Unit #${item.unitId}`} · {STATUS_LABEL[item.status] ?? item.status}
              </Text>
              <Text style={styles.detail}>{formatDateTime(item.endTime ?? item.startTime)}</Text>
              {subTab === 'history' ? (
                <View style={styles.rowActions}>
                  <AppPressable style={styles.rowActionLink} onPress={() => setRenaming(item)}>
                    <Text style={styles.rowActionRename}>Ubah Nama</Text>
                  </AppPressable>
                  <AppPressable style={styles.rowActionLink} onPress={() => handleDeleteOne(item)}>
                    <Text style={styles.rowActionDelete}>Hapus</Text>
                  </AppPressable>
                </View>
              ) : null}
            </View>
          );
        }}
      />

      <DateRangeCalendarModal
        visible={calendarOpen}
        startDate={customStart}
        endDate={customEnd}
        onClose={() => setCalendarOpen(false)}
        onApply={(start, end) => {
          setCustomStart(start);
          setCustomEnd(end);
          setPeriod('custom');
          setCalendarOpen(false);
        }}
      />

      <RenameModal session={renaming} onClose={() => setRenaming(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  title: { fontSize: 24, fontWeight: '800', color: colors.text, letterSpacing: -0.4 },
  subtitle: { fontSize: 13, color: colors.textDim, marginTop: 2 },
  clearBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  clearBtnText: { color: colors.danger, fontSize: 12, fontWeight: '800' },
  segmentRow: {
    flexDirection: 'row',
    gap: 4,
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 4,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    width: '92%',
    maxWidth: 688,
    alignSelf: 'center',
  },
  segmentBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: { backgroundColor: colors.primary },
  segmentText: { fontSize: 13, fontWeight: '700', color: colors.textDim },
  segmentTextActive: { color: colors.onPrimary, fontWeight: '800' },
  periodRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    marginBottom: 10,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  periodTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodTabActive: { backgroundColor: colors.text, borderColor: colors.text },
  periodText: { color: colors.textDim, fontSize: 13, fontWeight: '700' },
  periodTextActive: { color: colors.onPrimary, fontWeight: '800' },
  rangeBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    backgroundColor: colors.primaryBg,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    width: '92%',
    maxWidth: 688,
    alignSelf: 'center',
  },
  rangeBarText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  rangeBarAction: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  totalBox: {
    marginBottom: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 16,
    padding: 16,
    width: '92%',
    maxWidth: 688,
    alignSelf: 'center',
  },
  totalLabel: { color: colors.textDim, fontSize: 13 },
  totalValue: { color: colors.primary, fontSize: 30, fontWeight: '800', marginTop: 4 },
  totalCount: { color: colors.textDim, fontSize: 13, marginTop: 4 },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    flexGrow: 1,
  },
  row: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  customerName: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: '800', color: colors.text },
  cost: { fontWeight: '800', color: colors.primary, fontSize: 15, flexShrink: 0 },
  detail: { color: colors.textDim, fontSize: 13, marginTop: 3 },
  rowActions: { flexDirection: 'row', gap: 16, marginTop: 10 },
  rowActionLink: { paddingVertical: 4 },
  rowActionRename: { color: colors.active, fontSize: 13, fontWeight: '700' },
  rowActionDelete: { color: colors.danger, fontSize: 13, fontWeight: '700' },
  footerNote: { color: colors.textDim, fontSize: 12, textAlign: 'center', paddingVertical: 12 },
});
