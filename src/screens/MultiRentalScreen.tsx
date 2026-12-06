import { useCallback, useState } from 'react';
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
import type { InputMode, Unit } from '../types/models';

type Props = NativeStackScreenProps<RootStackParamList, 'MultiRental'>;

export default function MultiRentalScreen({ navigation }: Props) {
  const [units, setUnits] = useState<Unit[]>([]);
  const [rentedIds, setRentedIds] = useState<Set<number>>(new Set());
  const [selected, setSelected] = useState<number[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [mode, setMode] = useState<InputMode>('duration');
  const [minutes, setMinutes] = useState(0);
  const [amount, setAmount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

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

  function toggle(id: number) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  const chosen = units.filter((u) => selected.includes(u.id));
  const quotes = chosen.map((unit) => ({ unit, ...quoteRental(unit.hourlyRate, mode, minutes, amount) }));
  const total = quotes.reduce((sum, q) => sum + q.amount, 0);
  const hasRented = chosen.some((u) => rentedIds.has(u.id));

  async function save(kind: 'start' | 'book') {
    const error = !customerName.trim()
      ? 'Masukkan nama penyewa terlebih dahulu.'
      : quotes.length === 0
        ? 'Pilih minimal satu perangkat.'
        : quotes.some((q) => q.minutes <= 0 || q.amount <= 0)
          ? 'Masukkan durasi atau nominal sewa terlebih dahulu.'
          : null;
    if (error) {
      Alert.alert('Data belum lengkap', error);
      return;
    }
    setSaving(true);
    try {
      await createRentals(
        quotes.map((q) => ({
          unitId: q.unit.id,
          customerName: customerName.trim(),
          notes: null,
          inputMode: mode,
          plannedMinutes: q.minutes,
          plannedAmount: q.amount,
          rateSnapshot: q.unit.hourlyRate,
        })),
        kind
      );
      navigation.navigate('Home');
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
          <ScreenState title="Memuat perangkat" />
        ) : (
          <ScreenState title="Perangkat tidak dapat dimuat" actionLabel="Coba lagi" onAction={load} />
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
            style={styles.input}
            value={customerName}
            onChangeText={setCustomerName}
            placeholder="Masukkan nama penyewa"
            placeholderTextColor={colors.textDim}
            accessibilityLabel="Nama penyewa"
            editable={!saving}
            maxLength={60}
          />

          <Text style={[styles.label, styles.section]}>Perangkat ({selected.length} dipilih)</Text>
          {units.length === 0 ? <Text style={styles.hint}>Semua perangkat sudah dipesan.</Text> : null}
          <View style={styles.grid}>
            {units.map((u) => {
              const active = selected.includes(u.id);
              return (
                <AppPressable
                  key={u.id}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => toggle(u.id)}
                  disabled={saving}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: active }}
                >
                  <Text style={[styles.chipName, active && styles.chipNameActive]}>
                    {active ? '✓ ' : ''}
                    {u.name}
                  </Text>
                  <Text style={styles.chipMeta}>
                    {formatRupiah(u.hourlyRate)}/jam{rentedIds.has(u.id) ? ' · disewa' : ''}
                  </Text>
                </AppPressable>
              );
            })}
          </View>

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
            <Text style={styles.hint}>
              {mode === 'duration' ? 'Durasi ini berlaku untuk setiap perangkat.' : 'Nominal ini berlaku untuk setiap perangkat.'}
            </Text>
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
              <View style={styles.summaryRow}>
                <Text style={styles.totalText}>Total</Text>
                <Text style={styles.totalText}>{formatRupiah(total)}</Text>
              </View>
            </View>
          ) : null}

          {!hasRented ? (
            <AppPressable style={styles.start} onPress={() => save('start')} disabled={saving}>
              <Text style={styles.startText}>{saving ? 'Menyimpan...' : 'Mulai Sewa'}</Text>
            </AppPressable>
          ) : (
            <Text style={styles.warning}>Ada perangkat yang sedang disewa, jadi hanya bisa dibooking.</Text>
          )}
          <AppPressable style={styles.book} onPress={() => save('book')} disabled={saving}>
            <Text style={styles.bookText}>Simpan booking</Text>
          </AppPressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 40, width: '100%', maxWidth: 640, alignSelf: 'center' },
  section: { marginTop: 24 },
  label: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    minHeight: 52,
    paddingHorizontal: 14,
    fontSize: 16,
    backgroundColor: colors.input,
    color: colors.text,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 64,
    justifyContent: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primaryBg },
  chipName: { color: colors.text, fontSize: 16, fontWeight: '700' },
  chipNameActive: { color: colors.primary },
  chipMeta: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  hint: { color: colors.textDim, fontSize: 13, marginTop: 8 },
  summary: { backgroundColor: colors.surfaceAlt, borderRadius: 14, padding: 16 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 3 },
  summaryText: { color: colors.textDim, fontSize: 14 },
  totalText: { color: colors.primary, fontSize: 17, fontWeight: '800', marginTop: 6 },
  warning: { color: colors.warning, fontSize: 13, marginTop: 24, textAlign: 'center' },
  start: { marginTop: 24, backgroundColor: colors.primary, borderRadius: 12, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  startText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
  book: { marginTop: 12, borderWidth: 1, borderColor: colors.primary, borderRadius: 12, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  bookText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
});
