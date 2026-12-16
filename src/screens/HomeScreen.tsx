import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { listUnits } from '../db/units.repo';
import {
  activateBooking,
  cancelBooking,
  completeSession,
  listActiveSessions,
  listBookedSessions,
  listPausedSessions,
  pauseSession,
  resumeSession,
} from '../db/sessions.repo';
import RentedUnitCard from '../components/RentedUnitCard';
import SessionActionSheet from '../components/SessionActionSheet';
import RenameModal from '../components/RenameModal';
import AppPressable from '../components/AppPressable';
import ScreenState from '../components/ScreenState';
import { PlusIcon } from '../components/AppIcons';
import { useAlarms } from '../context/AlarmContext';
import { subscribeDataVersion } from '../db/dataVersion';
import { remainingMinutes } from '../utils/billing';
import { formatDuration, formatRupiah } from '../utils/format';
import { colors } from '../theme/colors';
import type { RootStackParamList } from '../navigation/RootNavigator';
import type { RentalSession, Unit, UnitCategory } from '../types/models';

const FILTERS: ('Semua' | UnitCategory)[] = ['Semua', 'HP', 'PC'];

type Row =
  | { kind: 'header'; key: string; title: string }
  | { kind: 'rented'; key: string; unit: Unit; session: RentalSession }
  | { kind: 'booked'; key: string; unit: Unit | null; session: RentalSession }
  | { kind: 'paused'; key: string; unit: Unit | null; session: RentalSession }
  | { kind: 'empty'; key: string; text: string };

export default function HomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [units, setUnits] = useState<Unit[]>([]);
  const [activeSessions, setActiveSessions] = useState<RentalSession[]>([]);
  const [pausedSessions, setPausedSessions] = useState<RentalSession[]>([]);
  const [bookedSessions, setBookedSessions] = useState<RentalSession[]>([]);
  const [filter, setFilter] = useState<'Semua' | UnitCategory>('Semua');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [selectedSession, setSelectedSession] = useState<RentalSession | null>(null);
  const [renaming, setRenaming] = useState<RentalSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const { ringingAlarms, dismissAlarm } = useAlarms();

  const load = useCallback(async () => {
    try {
      const [u, active, paused, booked] = await Promise.all([
        listUnits(),
        listActiveSessions(),
        listPausedSessions(),
        listBookedSessions(),
      ]);
      setUnits(u);
      setActiveSessions(active);
      setPausedSessions(paused);
      setBookedSessions(booked);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  useEffect(() => subscribeDataVersion(load), [load]);

  const unitsById = useMemo(() => Object.fromEntries(units.map((u) => [u.id, u])), [units]);

  const groupSizes = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const s of [...activeSessions, ...bookedSessions, ...pausedSessions]) {
      if (s.groupId != null) counts[s.groupId] = (counts[s.groupId] ?? 0) + 1;
    }
    return counts;
  }, [activeSessions, bookedSessions, pausedSessions]);

  const idleCount = useMemo(() => {
    const bookedIds = new Set(bookedSessions.map((s) => s.unitId));
    return units.filter((u) => u.status === 'idle' && !bookedIds.has(u.id)).length;
  }, [units, bookedSessions]);

  async function handlePause(session: RentalSession) {
    setBusyId(session.id);
    try {
      await pauseSession(session.id);
      setSelectedSession(null);
    } catch (e) {
      Alert.alert('Gagal menjeda sewa', String((e as Error).message ?? e));
    } finally {
      setBusyId(null);
    }
  }

  async function handleFinish(session: RentalSession) {
    setBusyId(session.id);
    try {
      await completeSession(session.id);
      setSelectedSession(null);
    } catch (e) {
      Alert.alert('Gagal menyelesaikan sewa', String((e as Error).message ?? e));
    } finally {
      setBusyId(null);
    }
  }

  function confirmFinish(session: RentalSession) {
    const unit = unitsById[session.unitId];
    Alert.alert(
      'Selesaikan sewa?',
      `Sesi ${unit ? unit.name : 'unit'} atas nama ${session.customerName} akan ditutup.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Selesaikan',
          style: 'destructive',
          onPress: () => handleFinish(session),
        },
      ]
    );
  }

  async function handleActivateBooking(session: RentalSession) {
    setBusyId(session.id);
    try {
      await activateBooking(session.id);
      setSelectedSession(null);
    } catch (e) {
      Alert.alert('Gagal memulai booking', String((e as Error).message ?? e));
    } finally {
      setBusyId(null);
    }
  }

  function confirmCancelBooking(session: RentalSession) {
    const unit = unitsById[session.unitId];
    Alert.alert(
      'Batalkan booking?',
      `Booking ${session.customerName}${unit ? ` di ${unit.name}` : ''} akan dibatalkan dan unit kembali tersedia.`,
      [
        { text: 'Tidak', style: 'cancel' },
        {
          text: 'Batalkan',
          style: 'destructive',
          onPress: async () => {
            setBusyId(session.id);
            try {
              await cancelBooking(session.id);
              setSelectedSession(null);
            } catch (e) {
              Alert.alert('Gagal membatalkan booking', String((e as Error).message ?? e));
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  }

  async function handleResume(session: RentalSession) {
    setBusyId(session.id);
    try {
      await resumeSession(session.id);
      setSelectedSession(null);
    } catch (e) {
      Alert.alert('Tidak bisa melanjutkan', String((e as Error).message ?? e));
    } finally {
      setBusyId(null);
    }
  }

  const now = Date.now();

  const rows: Row[] = useMemo(() => {
    const matchesFilter = (unitId: number) => {
      if (filter === 'Semua') return true;
      return unitsById[unitId]?.category === filter;
    };

    const rented = activeSessions
      .filter((s) => matchesFilter(s.unitId))
      .sort((a, b) => remainingMinutes(a, now) - remainingMinutes(b, now));
    const booked = bookedSessions.filter((s) => matchesFilter(s.unitId));
    const paused = pausedSessions.filter((s) => matchesFilter(s.unitId));

    const list: Row[] = [];
    if (rented.length > 0) {
      list.push({ kind: 'header', key: 'h-rented', title: `Sedang Berjalan (${rented.length})` });
      for (const session of rented) {
        const unit = unitsById[session.unitId];
        if (unit) list.push({ kind: 'rented', key: `r-${session.id}`, unit, session });
      }
    }
    if (booked.length > 0) {
      list.push({ kind: 'header', key: 'h-booked', title: `Dipesan (${booked.length})` });
      for (const session of booked) {
        list.push({ kind: 'booked', key: `b-${session.id}`, unit: unitsById[session.unitId] ?? null, session });
      }
    }
    if (paused.length > 0) {
      list.push({ kind: 'header', key: 'h-paused', title: `Dijeda (${paused.length})` });
      for (const session of paused) {
        list.push({ kind: 'paused', key: `p-${session.id}`, unit: unitsById[session.unitId] ?? null, session });
      }
    }
    if (list.length === 0) {
      list.push({
        kind: 'empty',
        key: 'e-none',
        text:
          filter === 'Semua'
            ? 'Belum ada sewa aktif. Tekan "+ Mulai Sewa" di atas untuk memulai.'
            : `Belum ada sewa aktif pada kategori ${filter}.`,
      });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitsById, activeSessions, bookedSessions, pausedSessions, filter]);

  const activeSheetUnit = selectedSession ? (unitsById[selectedSession.unitId] ?? null) : null;
  const activeSheetGroupSize =
    selectedSession?.groupId != null ? (groupSizes[selectedSession.groupId] ?? 1) : 1;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>PhoneRent</Text>
          {!loading && !loadError ? (
            <Text style={styles.summary}>
              {activeSessions.length} berjalan · {idleCount} unit kosong
            </Text>
          ) : null}
        </View>
        <AppPressable
          style={styles.startCta}
          onPress={() => navigation.navigate('StartRental', {})}
          accessibilityLabel="Mulai sewa baru"
        >
          <PlusIcon color={colors.onPrimary} size={16} />
          <Text style={styles.startCtaText}>Mulai Sewa</Text>
        </AppPressable>
      </View>

      {ringingAlarms.length > 0 && (
        <View style={styles.alarmBanner}>
          {ringingAlarms.map((a) => (
            <View key={a.sessionId} style={styles.alarmRow}>
              <View style={styles.alarmInfo}>
                <Text style={styles.alarmTitle}>WAKTU HABIS · {a.unitName}</Text>
                <Text style={styles.alarmText}>Sewa {a.customerName} sudah selesai</Text>
              </View>
              <AppPressable
                style={styles.alarmDismiss}
                onPress={() => dismissAlarm(a.sessionId)}
                accessibilityLabel={`Matikan alarm ${a.unitName}`}
              >
                <Text style={styles.alarmDismissText}>Matikan</Text>
              </AppPressable>
            </View>
          ))}
        </View>
      )}

      {!loading && !loadError ? (
        <View style={styles.filterRow}>
          {FILTERS.map((cat) => (
            <AppPressable
              key={cat}
              style={[styles.filterChip, filter === cat && styles.filterChipActive]}
              onPress={() => setFilter(cat)}
            >
              <Text style={[styles.filterChipText, filter === cat && styles.filterChipTextActive]}>{cat}</Text>
            </AppPressable>
          ))}
        </View>
      ) : null}

      <FlatList
        data={loading || loadError ? [] : rows}
        keyExtractor={(row) => row.key}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          loading ? (
            <ScreenState title="Memuat status rental" />
          ) : loadError ? (
            <ScreenState
              title="Status rental tidak dapat dimuat"
              message="Periksa penyimpanan aplikasi, lalu coba lagi."
              actionLabel="Coba lagi"
              onAction={load}
            />
          ) : null
        }
        renderItem={({ item }) => {
          if (item.kind === 'header') {
            return <Text style={styles.sectionTitle}>{item.title}</Text>;
          }
          if (item.kind === 'rented') {
            return (
              <RentedUnitCard
                unit={item.unit}
                session={item.session}
                onPause={() => handlePause(item.session)}
                onFinish={() => handleFinish(item.session)}
                onExtend={() => navigation.navigate('ExtendSession', { sessionId: item.session.id })}
                onSwap={() => navigation.navigate('SwapDevice', { sessionId: item.session.id })}
                onRename={() => setRenaming(item.session)}
                groupSize={item.session.groupId != null ? (groupSizes[item.session.groupId] ?? 1) : 1}
              />
            );
          }
          if (item.kind === 'booked') {
            const busy = busyId === item.session.id;
            return (
              <View style={styles.waitingCard}>
                <AppPressable style={styles.waitingCopy} onPress={() => setSelectedSession(item.session)} disabled={busy}>
                  <View style={styles.waitingTitleRow}>
                    <Text style={styles.waitingCustomer} numberOfLines={1}>
                      {item.session.customerName}
                    </Text>
                    <View style={styles.waitingBadge}>
                      <Text style={styles.waitingBadgeText}>Dipesan</Text>
                    </View>
                  </View>
                  <Text style={styles.waitingMeta}>
                    {item.unit ? item.unit.name : 'Unit'} · {formatDuration(item.session.plannedMinutes ?? 0)} ·{' '}
                    {formatRupiah(item.session.plannedAmount ?? 0)}
                  </Text>
                </AppPressable>
                <AppPressable
                  style={styles.waitingActionBtn}
                  onPress={() => handleActivateBooking(item.session)}
                  disabled={busy}
                >
                  <Text style={styles.waitingActionText}>Mulai</Text>
                </AppPressable>
              </View>
            );
          }
          if (item.kind === 'paused') {
            const busy = busyId === item.session.id;
            return (
              <View style={styles.waitingCard}>
                <AppPressable style={styles.waitingCopy} onPress={() => setSelectedSession(item.session)} disabled={busy}>
                  <View style={styles.waitingTitleRow}>
                    <Text style={styles.waitingCustomer} numberOfLines={1}>
                      {item.session.customerName}
                    </Text>
                    <View style={styles.waitingBadge}>
                      <Text style={styles.waitingBadgeText}>Dijeda</Text>
                    </View>
                  </View>
                  <Text style={styles.waitingMeta}>
                    {item.unit ? item.unit.name : 'Unit'} · Sisa{' '}
                    {formatDuration(Math.max(0, remainingMinutes(item.session, now)))}
                  </Text>
                </AppPressable>
                <AppPressable
                  style={styles.waitingActionBtn}
                  onPress={() => handleResume(item.session)}
                  disabled={busy}
                >
                  <Text style={styles.waitingActionText}>Lanjut</Text>
                </AppPressable>
              </View>
            );
          }
          return <Text style={styles.emptyText}>{item.text}</Text>;
        }}
      />

      <SessionActionSheet
        visible={selectedSession != null}
        session={selectedSession}
        unit={activeSheetUnit}
        groupSize={activeSheetGroupSize}
        busy={selectedSession != null && busyId === selectedSession.id}
        onClose={() => setSelectedSession(null)}
        onExtend={() => {
          if (!selectedSession) return;
          const id = selectedSession.id;
          setSelectedSession(null);
          navigation.navigate('ExtendSession', { sessionId: id });
        }}
        onPause={() => selectedSession && handlePause(selectedSession)}
        onResume={() => selectedSession && handleResume(selectedSession)}
        onSwap={() => {
          if (!selectedSession) return;
          const id = selectedSession.id;
          setSelectedSession(null);
          navigation.navigate('SwapDevice', { sessionId: id });
        }}
        onRename={() => {
          if (!selectedSession) return;
          const target = selectedSession;
          setSelectedSession(null);
          setRenaming(target);
        }}
        onFinish={() => selectedSession && confirmFinish(selectedSession)}
        onActivateBooking={() => selectedSession && handleActivateBooking(selectedSession)}
        onCancelBooking={() => selectedSession && confirmCancelBooking(selectedSession)}
      />

      <RenameModal session={renaming} onClose={() => setRenaming(null)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.text,
    letterSpacing: -0.5,
  },
  summary: {
    color: colors.textDim,
    fontSize: 13,
    marginTop: 2,
  },
  startCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    minHeight: 44,
  },
  startCtaText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    marginBottom: 8,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  filterChipActive: {
    backgroundColor: colors.text,
    borderColor: colors.text,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textDim,
  },
  filterChipTextActive: {
    color: colors.onPrimary,
  },
  alarmBanner: {
    paddingHorizontal: 16,
    marginBottom: 10,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  alarmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerBg,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: 14,
    marginBottom: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 10,
  },
  alarmInfo: {
    flex: 1,
  },
  alarmTitle: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '800',
  },
  alarmText: {
    color: colors.text,
    fontSize: 13,
    marginTop: 2,
  },
  alarmDismiss: {
    backgroundColor: colors.danger,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  alarmDismissText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    flexGrow: 1,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.textDim,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 10,
    marginTop: 14,
  },
  emptyText: {
    color: colors.textDim,
    fontSize: 15,
    lineHeight: 22,
    paddingVertical: 36,
    textAlign: 'center',
  },
  waitingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.warningSurface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.warning,
  },
  waitingCopy: {
    flex: 1,
    minWidth: 0,
  },
  waitingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  waitingCustomer: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.text,
  },
  waitingBadge: {
    backgroundColor: colors.warningBg,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  waitingBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.warning,
  },
  waitingMeta: {
    fontSize: 13,
    color: colors.textDim,
    marginTop: 4,
  },
  waitingActionBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    minHeight: 40,
    justifyContent: 'center',
  },
  waitingActionText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '800',
  },
});
