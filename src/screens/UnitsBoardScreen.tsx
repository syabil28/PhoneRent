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
import { subscribeDataVersion } from '../db/dataVersion';
import { remainingMinutes } from '../utils/billing';
import { formatRupiah } from '../utils/format';
import { colors } from '../theme/colors';
import type { RootStackParamList } from '../navigation/RootNavigator';
import type { RentalSession, Unit, UnitCategory } from '../types/models';
import AppPressable from '../components/AppPressable';
import ScreenState from '../components/ScreenState';
import SessionActionSheet from '../components/SessionActionSheet';
import RenameModal from '../components/RenameModal';

const FILTERS: ('Semua' | UnitCategory)[] = ['Semua', 'PS', 'HP', 'PC'];

export default function UnitsBoardScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [units, setUnits] = useState<Unit[]>([]);
  const [activeSessions, setActiveSessions] = useState<RentalSession[]>([]);
  const [bookedSessions, setBookedSessions] = useState<RentalSession[]>([]);
  const [pausedSessions, setPausedSessions] = useState<RentalSession[]>([]);
  const [filter, setFilter] = useState<'Semua' | UnitCategory>('Semua');
  const [editMode, setEditMode] = useState(false);
  const [selectedSession, setSelectedSession] = useState<RentalSession | null>(null);
  const [renaming, setRenaming] = useState<RentalSession | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    try {
      const [u, active, booked, paused] = await Promise.all([
        listUnits(),
        listActiveSessions(),
        listBookedSessions(),
        listPausedSessions(),
      ]);
      setUnits(u);
      setActiveSessions(active);
      setBookedSessions(booked);
      setPausedSessions(paused);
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

  const activeByUnit = useMemo(() => Object.fromEntries(activeSessions.map((s) => [s.unitId, s])), [activeSessions]);
  const bookedByUnit = useMemo(() => Object.fromEntries(bookedSessions.map((s) => [s.unitId, s])), [bookedSessions]);
  const pausedByUnit = useMemo(() => Object.fromEntries(pausedSessions.map((s) => [s.unitId, s])), [pausedSessions]);
  const unitsById = useMemo(() => Object.fromEntries(units.map((u) => [u.id, u])), [units]);

  const groupSizes = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const s of [...activeSessions, ...bookedSessions, ...pausedSessions]) {
      if (s.groupId != null) counts[s.groupId] = (counts[s.groupId] ?? 0) + 1;
    }
    return counts;
  }, [activeSessions, bookedSessions, pausedSessions]);

  const visibleUnits = useMemo(
    () => (filter === 'Semua' ? units : units.filter((u) => u.category === filter)),
    [units, filter]
  );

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

  function confirmFinish(session: RentalSession) {
    const unit = unitsById[session.unitId];
    Alert.alert('Selesaikan sewa?', `Sesi ${unit ? unit.name : 'unit'} akan ditutup.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Selesaikan',
        style: 'destructive',
        onPress: async () => {
          setBusyId(session.id);
          try {
            await completeSession(session.id);
            setSelectedSession(null);
          } catch (e) {
            Alert.alert('Gagal menyelesaikan sewa', String((e as Error).message ?? e));
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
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
    Alert.alert('Batalkan booking?', `Booking ${session.customerName} akan dibatalkan.`, [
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
    ]);
  }

  const now = Date.now();
  const sheetUnit = selectedSession ? (unitsById[selectedSession.unitId] ?? null) : null;
  const sheetGroupSize =
    selectedSession?.groupId != null ? (groupSizes[selectedSession.groupId] ?? 1) : 1;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Daftar Unit</Text>
          <Text style={styles.subtitle}>
            {editMode ? 'Tap unit untuk ubah nama atau tarif' : 'Tap unit kosong untuk sewa, atau unit aktif untuk kelola'}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <AppPressable
            style={[styles.modeBtn, editMode && styles.modeBtnActive]}
            onPress={() => setEditMode((prev) => !prev)}
          >
            <Text style={[styles.modeBtnText, editMode && styles.modeBtnTextActive]}>
              {editMode ? 'Selesai' : 'Edit'}
            </Text>
          </AppPressable>
          <AppPressable style={styles.addBtn} onPress={() => navigation.navigate('UnitEdit', { unitId: null })}>
            <Text style={styles.addBtnText}>+ Unit</Text>
          </AppPressable>
        </View>
      </View>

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

      <FlatList
        data={loading || loadError ? [] : visibleUnits}
        keyExtractor={(u) => String(u.id)}
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          loading ? (
            <ScreenState title="Memuat daftar unit" />
          ) : loadError ? (
            <ScreenState title="Daftar unit tidak dapat dimuat" actionLabel="Coba lagi" onAction={load} />
          ) : (
            <ScreenState
              title="Belum ada unit"
              message='Tekan "+ Unit" di kanan atas untuk menambahkan unit baru.'
            />
          )
        }
        renderItem={({ item }) => {
          const active = activeByUnit[item.id];
          const booked = bookedByUnit[item.id];
          const paused = pausedByUnit[item.id];
          const isOvertime = active ? remainingMinutes(active, now) <= 0 : false;
          const session = active ?? booked ?? paused ?? null;

          const cardStyle = isOvertime
            ? styles.cardDanger
            : active
              ? styles.cardActive
              : booked || paused
                ? styles.cardWarning
                : styles.cardIdle;

          const badgeStyle = isOvertime
            ? styles.badgeDanger
            : active
              ? styles.badgeActive
              : booked || paused
                ? styles.badgeWarning
                : styles.badgeIdle;

          const badgeTextStyle = isOvertime
            ? styles.badgeTextDanger
            : active
              ? styles.badgeTextActive
              : booked || paused
                ? styles.badgeTextWarning
                : styles.badgeTextIdle;

          const statusLabel = isOvertime
            ? 'Habis'
            : active
              ? 'Berjalan'
              : booked
                ? 'Dipesan'
                : paused
                  ? 'Dijeda'
                  : 'Kosong';

          function handlePress() {
            if (editMode) {
              navigation.navigate('UnitEdit', { unitId: item.id });
              return;
            }
            if (session) {
              setSelectedSession(session);
            } else {
              navigation.navigate('StartRental', { unitId: item.id });
            }
          }

          return (
            <AppPressable
              style={[styles.card, cardStyle]}
              onPress={handlePress}
              onLongPress={() => navigation.navigate('UnitEdit', { unitId: item.id })}
            >
              <View style={styles.cardTop}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <View style={[styles.badge, badgeStyle]}>
                  <Text style={[styles.badgeText, badgeTextStyle]}>{statusLabel}</Text>
                </View>
              </View>
              <Text style={styles.rate}>
                {item.category} · {formatRupiah(item.hourlyRate)}/jam
              </Text>
              <Text style={[styles.footerText, !session && !editMode && styles.footerTextIdle]} numberOfLines={1}>
                {editMode ? 'Tap untuk edit →' : session ? session.customerName : 'Tap untuk sewa →'}
              </Text>
            </AppPressable>
          );
        }}
      />

      <SessionActionSheet
        visible={selectedSession != null}
        session={selectedSession}
        unit={sheetUnit}
        groupSize={sheetGroupSize}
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
  container: { flex: 1, backgroundColor: colors.bg },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  headerCopy: { flex: 1, minWidth: 0 },
  title: { fontSize: 24, fontWeight: '800', color: colors.text, letterSpacing: -0.4 },
  subtitle: { fontSize: 13, color: colors.textDim, marginTop: 2 },
  headerActions: { flexDirection: 'row', gap: 8 },
  modeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  modeBtnActive: {
    backgroundColor: colors.warningBg,
    borderColor: colors.warning,
  },
  modeBtnText: { fontSize: 13, fontWeight: '700', color: colors.textDim },
  modeBtnTextActive: { color: colors.warning },
  addBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: colors.primaryBg,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  addBtnText: { fontSize: 13, fontWeight: '800', color: colors.primary },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    marginBottom: 12,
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
  filterChipActive: { backgroundColor: colors.text, borderColor: colors.text },
  filterChipText: { fontSize: 13, fontWeight: '700', color: colors.textDim },
  filterChipTextActive: { color: colors.onPrimary },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    flexGrow: 1,
  },
  gridRow: { gap: 10 },
  card: {
    flex: 1,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    minHeight: 112,
    justifyContent: 'space-between',
  },
  cardIdle: { backgroundColor: colors.surface, borderColor: colors.primary },
  cardActive: { backgroundColor: colors.activeSurface, borderColor: colors.active },
  cardWarning: { backgroundColor: colors.warningSurface, borderColor: colors.warning },
  cardDanger: { backgroundColor: colors.dangerSurface, borderColor: colors.danger },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  name: { flex: 1, fontSize: 16, fontWeight: '800', color: colors.text },
  badge: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  badgeIdle: { backgroundColor: colors.primaryBg },
  badgeActive: { backgroundColor: colors.activeBg },
  badgeWarning: { backgroundColor: colors.warningBg },
  badgeDanger: { backgroundColor: colors.dangerBg },
  badgeText: { fontSize: 11, fontWeight: '800' },
  badgeTextIdle: { color: colors.primary },
  badgeTextActive: { color: colors.active },
  badgeTextWarning: { color: colors.warning },
  badgeTextDanger: { color: colors.danger },
  rate: { fontSize: 13, color: colors.textDim, marginTop: 6 },
  footerText: { fontSize: 13, fontWeight: '700', color: colors.text, marginTop: 8 },
  footerTextIdle: { color: colors.primary },
});
