import { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createRentals, listActiveSessions, listBookedSessions } from '../db/sessions.repo';
import { listUnits } from '../db/units.repo';
import DualInputToggle from '../components/DualInputToggle';
import AppPressable from '../components/AppPressable';
import ScreenState from '../components/ScreenState';
import { quoteRental } from '../utils/billing';
import { formatDuration, formatRupiah } from '../utils/format';
import { colors } from '../theme/colors';
import type { RootStackParamList } from '../navigation/RootNavigator';
import type { InputMode, Unit, UnitCategory } from '../types/models';

type Props = NativeStackScreenProps<RootStackParamList, 'StartRental'>;

const FILTERS: ('Semua' | UnitCategory)[] = ['Semua', 'PS', 'HP', 'PC'];

export default function StartRentalScreen({ route, navigation }: Props) {
  const initialUnitId = route.params?.unitId;
  const [units, setUnits] = useState<Unit[]>([]);
  const [rentedIds, setRentedIds] = useState<Set<number>>(new Set());
  const [selected, setSelected] = useState<number[]>(initialUnitId ? [initialUnitId] : []);
  const [filter, setFilter] = useState<'Semua' | UnitCategory>('Semua');
  const [customerName, setCustomerName] = useState('');
  const [mode, setMode] = useState<InputMode>('duration');
  const [minutes, setMinutes] = useState(60);
  const [amount, setAmount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const nameInput = useRef<TextInput>(null);

  const load = useCallback(async () => {
    try {
      const [all, active, booked] = await Promise.all([listUnits(), listActiveSessions(), listBookedSessions()]);
      const bookedIds = new Set(booked.map((s) => s.unitId));
      const available = all.filter((u) => !bookedIds.has(u.id));
      setUnits(available);
      setRentedIds(new Set(active.map((s) => s.unitId)));
      setSelected((prev) => prev.filter((id) => available.some((u) => u.id === id)));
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

  function toggleUnit(id: number) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  const visibleUnits = useMemo(
    () => (filter === 'Semua' ? units : units.filter((u) => u.category === filter)),
    [units, filter]
  );

  const chosen = useMemo(() => units.filter((u) => selected.includes(u.id)), [units, selected]);
  const quotes = useMemo(
    () => chosen.map((unit) => ({ unit, ...quoteRental(unit.hourlyRate, mode, minutes, amount) })),
    [chosen, mode, minutes, amount]
  );
  const total = useMemo(() => quotes.reduce((sum, q) => sum + q.amount, 0), [quotes]);
  const hasRented = useMemo(() => chosen.some((u) => rentedIds.has(u.id)), [chosen, rentedIds]);

  async function save(kind: 'start' | 'book') {
    const trimmed = customerName.trim();
    const error = !trimmed
      ? 'Masukkan nama penyewa terlebih dahulu.'
      : quotes.length === 0
        ? 'Pilih minimal satu unit terlebih dahulu.'
        : quotes.some((q) => q.minutes <= 0 || q.amount <= 0)
          ? 'Masukkan durasi atau nominal sewa terlebih dahulu.'
          : null;

    if (error) {
      if (!trimmed) nameInput.current?.focus();
      Alert.alert('Data belum lengkap', error);
      return;
    }

    setSaving(true);
    try {
      await createRentals(
        quotes.map((q) => ({
          unitId: q.unit.id,
          customerName: trimmed,
          notes: null,
          inputMode: mode,
          plannedMinutes: q.minutes,
          plannedAmount: q.amount,
          rateSnapshot: q.unit.hourlyRate,
        })),
        kind
      );
      navigation.navigate('MainTabs', { screen: 'Beranda' });
    } catch (e) {
      Alert.alert(kind === 'start' ? 'Gagal memulai sewa' : 'Gagal membuat booking', String((e as Error).message ?? e));
      load();
    } finally {
      setSaving(false);
    }
  }

  if (loading || loadError) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
        {loading ? (
          <ScreenState title="Memuat daftar unit" />
        ) : (
          <ScreenState title="Daftar unit tidak dapat dimuat" actionLabel="Coba lagi" onAction={load} />
        )}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>Nama penyewa</Text>
          <TextInput
            ref={nameInput}
            style={styles.input}
            value={customerName}
            onChangeText={setCustomerName}
            placeholder="Contoh: Raka"
            placeholderTextColor={colors.textDim}
            accessibilityLabel="Nama penyewa"
            editable={!saving}
            maxLength={60}
            returnKeyType="done"
          />

          <View style={[styles.unitHeaderRow, styles.section]}>
            <Text style={styles.labelInline}>Pilih unit ({chosen.length} dipilih)</Text>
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
          </View>

          {visibleUnits.length === 0 ? (
            <Text style={styles.hint}>Tidak ada unit yang tersedia pada kategori ini.</Text>
          ) : (
            <View style={styles.grid}>
              {visibleUnits.map((u) => {
                const isSelected = selected.includes(u.id);
                const isRented = rentedIds.has(u.id);
                return (
                  <AppPressable
                    key={u.id}
                    style={[styles.chip, isSelected && styles.chipActive]}
                    onPress={() => toggleUnit(u.id)}
                    disabled={saving}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isSelected }}
                  >
                    <View style={styles.chipTop}>
                      <Text style={[styles.chipName, isSelected && styles.chipNameActive]} numberOfLines={1}>
                        {isSelected ? '✓ ' : ''}
                        {u.name}
                      </Text>
                      <Text style={[styles.chipStatus, isRented ? styles.chipStatusBusy : styles.chipStatusIdle]}>
                        {isRented ? 'Dipakai' : 'Kosong'}
                      </Text>
                    </View>
                    <Text style={styles.chipMeta}>
                      {u.category} · {formatRupiah(u.hourlyRate)}/jam
                    </Text>
                  </AppPressable>
                );
              })}
            </View>
          )}

          <View style={styles.section}>
            <DualInputToggle
              hourlyRate={chosen[0]?.hourlyRate ?? 0}
              showDerived={false}
              onChange={(m, mins, amt) => {
                setMode(m);
                setMinutes(mins);
                setAmount(amt);
              }}
            />
            {chosen.length > 1 ? (
              <Text style={styles.hint}>
                {mode === 'duration' ? 'Durasi berlaku untuk setiap unit.' : 'Nominal berlaku untuk setiap unit.'}
              </Text>
            ) : null}
          </View>

          {quotes.length > 0 ? (
            <View style={[styles.summary, styles.section]}>
              {quotes.map((q) => (
                <View key={q.unit.id} style={styles.summaryRow}>
                  <Text style={styles.summaryText}>
                    {q.unit.name} · {formatDuration(q.minutes)}
                  </Text>
                  <Text style={styles.summaryText}>{formatRupiah(q.amount)}</Text>
                </View>
              ))}
              <View style={styles.summaryTotalRow}>
                <Text style={styles.totalLabel}>Total ({quotes.length} unit)</Text>
                <Text style={styles.totalText}>{formatRupiah(total)}</Text>
              </View>
            </View>
          ) : null}

          {!hasRented ? (
            <AppPressable style={styles.startButton} onPress={() => save('start')} disabled={saving}>
              <Text style={styles.startButtonText}>{saving ? 'Menyimpan...' : 'Mulai Sewa Sekarang'}</Text>
            </AppPressable>
          ) : (
            <View style={styles.busyNoteBox}>
              <Text style={styles.busyNoteText}>
                Ada unit yang sedang dipakai — pesanan hanya bisa disimpan sebagai Booking.
              </Text>
            </View>
          )}

          <AppPressable style={styles.bookButton} onPress={() => save('book')} disabled={saving}>
            <Text style={styles.bookButtonText}>Simpan Booking (Bayar Sekarang, Mulai Nanti)</Text>
          </AppPressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 40, width: '100%', maxWidth: 640, alignSelf: 'center' },
  section: { marginTop: 22 },
  label: { fontSize: 14, fontWeight: '700', color: colors.textDim, marginBottom: 8 },
  labelInline: { fontSize: 14, fontWeight: '700', color: colors.textDim },
  unitHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  filterChipActive: {
    backgroundColor: colors.text,
    borderColor: colors.text,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textDim,
  },
  filterChipTextActive: {
    color: colors.onPrimary,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 12,
    minHeight: 50,
    paddingHorizontal: 14,
    fontSize: 16,
    backgroundColor: colors.input,
    color: colors.text,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 62,
    justifyContent: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.surface,
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primaryBg },
  chipTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  chipName: { color: colors.text, fontSize: 15, fontWeight: '800', flex: 1 },
  chipNameActive: { color: colors.primary },
  chipStatus: { fontSize: 12, fontWeight: '700' },
  chipStatusIdle: { color: colors.primary },
  chipStatusBusy: { color: colors.active },
  chipMeta: { color: colors.textDim, fontSize: 12, marginTop: 3 },
  hint: { color: colors.textDim, fontSize: 13, marginTop: 8 },
  summary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 14,
    padding: 14,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 3 },
  summaryText: { color: colors.textDim, fontSize: 14 },
  summaryTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    marginTop: 8,
    paddingTop: 10,
  },
  totalLabel: { color: colors.text, fontSize: 14, fontWeight: '700' },
  totalText: { color: colors.primary, fontSize: 18, fontWeight: '800' },
  busyNoteBox: {
    marginTop: 20,
    backgroundColor: colors.warningBg,
    borderWidth: 1,
    borderColor: colors.warning,
    borderRadius: 12,
    padding: 12,
  },
  busyNoteText: { color: colors.warning, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  startButton: {
    marginTop: 20,
    backgroundColor: colors.primary,
    borderRadius: 12,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startButtonText: { color: colors.onPrimary, fontSize: 16, fontWeight: '800' },
  bookButton: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: colors.warning,
    backgroundColor: colors.warningSurface,
    borderRadius: 12,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  bookButtonText: { color: colors.warning, fontSize: 14, fontWeight: '700', textAlign: 'center' },
});
