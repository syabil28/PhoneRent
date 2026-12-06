import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { InputMode } from '../types/models';
import { costFromDuration, durationFromNominal } from '../utils/billing';
import { formatDuration, formatRupiah, formatThousands } from '../utils/format';
import { colors } from '../theme/colors';
import AppPressable from './AppPressable';

interface DualInputToggleProps {
  hourlyRate: number;
  onChange: (mode: InputMode, minutes: number, amount: number) => void;
  /** Sembunyikan hasil hitungan kalau tarifnya berbeda antar perangkat. */
  showDerived?: boolean;
}

const DURATION_PRESETS = [
  { label: '30 mnt', minutes: 30 },
  { label: '1 jam', minutes: 60 },
  { label: '2 jam', minutes: 120 },
  { label: '3 jam', minutes: 180 },
  { label: '5 jam', minutes: 300 },
];

const NOMINAL_PRESETS = [1000, 2000, 3000, 4000, 5000];

function digits2(text: string) {
  return text.replace(/[^0-9]/g, '').slice(0, 2);
}

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

export default function DualInputToggle({ hourlyRate, onChange, showDerived = true }: DualInputToggleProps) {
  const [mode, setMode] = useState<InputMode>('duration');
  const [h, setH] = useState('01');
  const [m, setM] = useState('00');
  const [customDuration, setCustomDuration] = useState(false);
  const [amountText, setAmountText] = useState('0');
  const [customNominal, setCustomNominal] = useState(false);

  const hourInputRef = useRef<TextInput>(null);
  const nominalInputRef = useRef<TextInput>(null);

  const minutes = (parseInt(h, 10) || 0) * 60 + (parseInt(m, 10) || 0);
  const amount = parseInt(amountText, 10) || 0;

  // Sinkronkan nilai awal dan hitung ulang otomatis saat tarif/unit berubah.
  useEffect(() => {
    if (mode === 'duration') {
      const amt = costFromDuration(hourlyRate, minutes);
      setAmountText(String(amt));
      onChange('duration', minutes, amt);
    } else {
      const mins = durationFromNominal(hourlyRate, amount);
      syncTimeFromMinutes(mins);
      onChange('nominal', mins, amount);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hourlyRate]);

  function syncTimeFromMinutes(mins: number) {
    const totalMinutes = Math.round(Math.max(0, mins));
    setH(pad2(Math.floor(totalMinutes / 60)));
    setM(pad2(totalMinutes % 60));
  }

  function selectMode(next: InputMode) {
    setMode(next);
    if (next === 'nominal' && amount === 0) {
      const defaultAmt = 5000;
      setAmountText(String(defaultAmt));
      setCustomNominal(false);
      const mins = durationFromNominal(hourlyRate, defaultAmt);
      syncTimeFromMinutes(mins);
      onChange('nominal', mins, defaultAmt);
      return;
    }
    onChange(next, minutes, amount);
  }

  function applyDurationPreset(presetMinutes: number) {
    setCustomDuration(false);
    syncTimeFromMinutes(presetMinutes);
    const amt = costFromDuration(hourlyRate, presetMinutes);
    setAmountText(String(amt));
    onChange('duration', presetMinutes, amt);
  }

  function enableCustomDuration() {
    setCustomDuration(true);
    setTimeout(() => hourInputRef.current?.focus(), 20);
  }

  function handleTimeChange(part: 'h' | 'm', text: string) {
    const clean = digits2(text);
    setCustomDuration(true);
    if (part === 'h') setH(clean);
    else setM(clean);
    const hh = parseInt(part === 'h' ? clean : h, 10) || 0;
    const mm = parseInt(part === 'm' ? clean : m, 10) || 0;
    const mins = hh * 60 + mm;
    const amt = costFromDuration(hourlyRate, mins);
    setAmountText(String(amt));
    onChange('duration', mins, amt);
  }

  function applyNominalPreset(presetAmt: number) {
    setCustomNominal(false);
    setAmountText(String(presetAmt));
    const mins = durationFromNominal(hourlyRate, presetAmt);
    syncTimeFromMinutes(mins);
    onChange('nominal', mins, presetAmt);
  }

  function enableCustomNominal() {
    setCustomNominal(true);
    setTimeout(() => nominalInputRef.current?.focus(), 20);
  }

  function handleAmountChange(text: string) {
    const digitsOnly = text.replace(/[^0-9]/g, '');
    setCustomNominal(true);
    setAmountText(digitsOnly);
    const amt = parseInt(digitsOnly, 10) || 0;
    const mins = durationFromNominal(hourlyRate, amt);
    syncTimeFromMinutes(mins);
    onChange('nominal', mins, amt);
  }

  const isPresetDuration = !customDuration && DURATION_PRESETS.some((p) => p.minutes === minutes);
  const isPresetNominal = !customNominal && NOMINAL_PRESETS.includes(amount);

  return (
    <View>
      <View style={styles.tabRow}>
        <AppPressable
          style={[styles.tab, mode === 'duration' && styles.tabActive]}
          onPress={() => selectMode('duration')}
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === 'duration' }}
        >
          <Text style={[styles.tabText, mode === 'duration' && styles.tabTextActive]}>Pilih Waktu</Text>
        </AppPressable>
        <AppPressable
          style={[styles.tab, mode === 'nominal' && styles.tabActive]}
          onPress={() => selectMode('nominal')}
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === 'nominal' }}
        >
          <Text style={[styles.tabText, mode === 'nominal' && styles.tabTextActive]}>Pilih Nominal</Text>
        </AppPressable>
      </View>

      {mode === 'duration' ? (
        <View>
          <Text style={styles.label}>Pilihan cepat</Text>
          <View style={styles.presetGrid}>
            {DURATION_PRESETS.map((p) => {
              const active = !customDuration && minutes === p.minutes;
              return (
                <AppPressable
                  key={p.minutes}
                  style={[styles.presetChip, active && styles.presetChipActive]}
                  onPress={() => applyDurationPreset(p.minutes)}
                >
                  <Text style={[styles.presetText, active && styles.presetTextActive]}>{p.label}</Text>
                </AppPressable>
              );
            })}
            <AppPressable
              style={[styles.presetChip, !isPresetDuration && styles.presetChipActive]}
              onPress={enableCustomDuration}
            >
              <Text style={[styles.presetText, !isPresetDuration && styles.presetTextActive]}>Custom</Text>
            </AppPressable>
          </View>

          <View style={styles.timeRow}>
            <View style={styles.timeField}>
              <Text style={styles.timeFieldLabel}>Jam</Text>
              <TextInput
                ref={hourInputRef}
                style={styles.timeInput}
                keyboardType="number-pad"
                value={h}
                selectTextOnFocus
                onChangeText={(t) => handleTimeChange('h', t)}
                maxLength={2}
                accessibilityLabel="Jam"
              />
            </View>
            <Text style={styles.timeSep}>:</Text>
            <View style={styles.timeField}>
              <Text style={styles.timeFieldLabel}>Menit</Text>
              <TextInput
                style={styles.timeInput}
                keyboardType="number-pad"
                value={m}
                selectTextOnFocus
                onChangeText={(t) => handleTimeChange('m', t)}
                maxLength={2}
                accessibilityLabel="Menit"
              />
            </View>
          </View>
          {showDerived ? <Text style={styles.derived}>Total {formatRupiah(amount)}</Text> : null}
        </View>
      ) : (
        <View>
          <Text style={styles.label}>Nominal cepat (Rp)</Text>
          <View style={styles.presetGrid}>
            {NOMINAL_PRESETS.map((amt) => {
              const active = !customNominal && amount === amt;
              return (
                <AppPressable
                  key={amt}
                  style={[styles.presetChip, active && styles.presetChipActive]}
                  onPress={() => applyNominalPreset(amt)}
                >
                  <Text style={[styles.presetText, active && styles.presetTextActive]}>{amt / 1000} rb</Text>
                </AppPressable>
              );
            })}
            <AppPressable
              style={[styles.presetChip, !isPresetNominal && styles.presetChipActive]}
              onPress={enableCustomNominal}
            >
              <Text style={[styles.presetText, !isPresetNominal && styles.presetTextActive]}>Custom</Text>
            </AppPressable>
          </View>

          <View style={styles.nominalBox}>
            <Text style={styles.rpPrefix}>Rp</Text>
            <TextInput
              ref={nominalInputRef}
              style={styles.nominalInput}
              keyboardType="number-pad"
              value={formatThousands(amount)}
              onChangeText={handleAmountChange}
              selectTextOnFocus
              accessibilityLabel="Nominal sewa dalam rupiah"
            />
          </View>
          {showDerived ? <Text style={styles.derived}>Durasi {formatDuration(minutes)}</Text> : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tabRow: {
    flexDirection: 'row',
    gap: 4,
    marginBottom: 16,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 9,
    justifyContent: 'center',
    minHeight: 44,
  },
  tabText: {
    color: colors.textDim,
    fontSize: 14,
    fontWeight: '700',
  },
  tabActive: {
    backgroundColor: colors.primary,
  },
  tabTextActive: {
    color: colors.onPrimary,
    fontWeight: '800',
  },
  label: {
    fontSize: 14,
    color: colors.textDim,
    fontWeight: '700',
    marginBottom: 8,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  presetChip: {
    flexBasis: '31%',
    flexGrow: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  presetChipActive: {
    backgroundColor: colors.primaryBg,
    borderColor: colors.primary,
  },
  presetText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  presetTextActive: {
    color: colors.primary,
    fontWeight: '800',
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  timeField: {
    flex: 1,
    backgroundColor: colors.input,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 12,
    paddingTop: 8,
    paddingBottom: 6,
    alignItems: 'center',
  },
  timeFieldLabel: {
    fontSize: 12,
    color: colors.textDim,
    fontWeight: '600',
  },
  timeInput: {
    width: '100%',
    minHeight: 40,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  timeSep: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.textDim,
  },
  nominalBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 12,
    minHeight: 52,
    paddingHorizontal: 14,
    backgroundColor: colors.input,
    gap: 8,
  },
  rpPrefix: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textDim,
  },
  nominalInput: {
    flex: 1,
    fontSize: 20,
    fontWeight: '800',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  derived: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: '800',
    color: colors.primary,
  },
});
