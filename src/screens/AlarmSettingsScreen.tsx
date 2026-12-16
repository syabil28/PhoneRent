import { useEffect, useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import Slider from '@react-native-community/slider';
import { Alert, AppState, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ALARM_SOUNDS } from '../audio/alarmSounds';
import { getAlarmSettings, setAlarmSettings, DEFAULT_ALARM_SETTINGS } from '../settings/alarmSettings';
import type { AlarmSettings, AlarmSoundId } from '../settings/alarmSettings';
import {
  getAlarmStatus,
  previewAlarm,
  requestNotificationPermission,
  scheduleTestAlarm,
} from '../alarm/alarmScheduler';
import { useAlarms } from '../context/AlarmContext';
import { colors } from '../theme/colors';
import AppPressable from '../components/AppPressable';
import ScreenState from '../components/ScreenState';

export default function AlarmSettingsScreen() {
  const [settings, setSettings] = useState<AlarmSettings>(DEFAULT_ALARM_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState(getAlarmStatus);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const { resync } = useAlarms();

  useEffect(() => {
    getAlarmSettings()
      .then(setSettings)
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);

  // Izin dan volume bisa diubah di pengaturan HP, jadi dibaca ulang saat kembali.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setStatus(getAlarmStatus());
    });
    return () => sub.remove();
  }, []);

  async function persist(next: AlarmSettings) {
    setSettings(next);
    setSaving(true);
    try {
      await setAlarmSettings(next);
      resync();
    } catch (e) {
      Alert.alert('Pengaturan tidak tersimpan', String((e as Error).message ?? e));
    } finally {
      setSaving(false);
    }
  }

  function selectSound(soundId: AlarmSoundId) {
    if (soundId === 'custom' && !settings.customSoundUri) {
      handlePickSound();
      return;
    }
    const next = { ...settings, soundId };
    previewAlarm(next);
    persist(next);
  }

  async function handlePickSound() {
    const result = await DocumentPicker.getDocumentAsync({ type: 'audio/*' });
    if (result.canceled || !result.assets[0]) return;
    const picked = result.assets[0];
    try {
      const dest = new File(Paths.document, `alarm-custom-${Date.now()}`);
      await new File(picked.uri).copy(dest);
      // File nada lama tidak dipakai lagi.
      if (settings.customSoundUri) {
        try {
          new File(settings.customSoundUri).delete();
        } catch {}
      }
      const next: AlarmSettings = {
        ...settings,
        soundId: 'custom',
        customSoundUri: dest.uri,
        customSoundName: picked.name,
      };
      previewAlarm(next);
      await persist(next);
    } catch (e) {
      Alert.alert('Gagal memuat nada', String(e));
    }
  }

  async function handleRequestPermission() {
    await requestNotificationPermission();
    const next = getAlarmStatus();
    setStatus(next);
    // Setelah ditolak dua kali, Android tidak menampilkan dialog lagi.
    if (!next.notificationsEnabled) Linking.openSettings();
  }

  function handleTestAlarm() {
    scheduleTestAlarm(settings, 15);
    Alert.alert('Tes terjadwal', 'Tutup aplikasi atau kunci layar. Alarm akan berbunyi dalam 15 detik.');
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
        <ScreenState title="Memuat pengaturan alarm" />
      </SafeAreaView>
    );
  }

  if (loadError) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
        <ScreenState
          title="Pengaturan alarm tidak dapat dimuat"
          message="Tutup layar ini, lalu buka kembali dari beranda."
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        {status.alarmVolume === 0 && (
          <View style={styles.permissionWarning}>
            <Text style={styles.permissionWarningTitle}>Volume alarm HP nol</Text>
            <Text style={styles.permissionWarningText}>Naikkan volume Alarm di pengaturan suara HP.</Text>
          </View>
        )}

        {!status.exactAllowed && (
          <AppPressable style={styles.permissionWarning} onPress={() => Linking.openSettings()}>
            <Text style={styles.permissionWarningTitle}>Alarm tepat waktu belum diizinkan</Text>
            <Text style={styles.permissionWarningText}>Izinkan "Alarm dan pengingat" di pengaturan aplikasi.</Text>
          </AppPressable>
        )}

        {!status.notificationsEnabled && (
          <AppPressable style={styles.permissionWarning} onPress={handleRequestPermission}>
            <Text style={styles.permissionWarningTitle}>Notifikasi belum aktif</Text>
            <Text style={styles.permissionWarningText}>Aktifkan izin agar tombol Matikan muncul saat aplikasi ditutup.</Text>
          </AppPressable>
        )}

        <Text style={styles.heading}>Nada alarm</Text>
        {ALARM_SOUNDS.map((sound) => (
          <AppPressable
            key={sound.id}
            style={[styles.soundRow, settings.soundId === sound.id && styles.soundRowActive]}
            onPress={() => selectSound(sound.id)}
            disabled={saving}
            accessibilityRole="radio"
            accessibilityState={{ checked: settings.soundId === sound.id }}
          >
            <Text style={[styles.soundLabel, settings.soundId === sound.id && styles.soundLabelActive]}>
              {sound.label}
            </Text>
            {settings.soundId === sound.id && <Text style={styles.checkmark}>✓</Text>}
          </AppPressable>
        ))}

        <AppPressable
          style={[styles.soundRow, settings.soundId === 'custom' && styles.soundRowActive]}
          onPress={() => selectSound('custom')}
          disabled={saving}
          accessibilityRole="radio"
          accessibilityState={{ checked: settings.soundId === 'custom' }}
        >
          <Text style={[styles.soundLabel, settings.soundId === 'custom' && styles.soundLabelActive]}>
            {settings.customSoundName ?? 'Pilih dari HP...'}
          </Text>
          {settings.soundId === 'custom' && <Text style={styles.checkmark}>✓</Text>}
        </AppPressable>
        {settings.customSoundUri && (
          <AppPressable style={styles.changeButton} onPress={handlePickSound} disabled={saving}>
            <Text style={styles.changeCustom}>Ganti file nada custom</Text>
          </AppPressable>
        )}

        <Text style={[styles.heading, styles.volumeLabel]}>Volume {Math.round(settings.volume * 100)}%</Text>
        <Slider
          minimumValue={0}
          maximumValue={1}
          value={settings.volume}
          onSlidingComplete={(value) => {
            const next = { ...settings, volume: value };
            persist(next);
            previewAlarm(next);
          }}
          minimumTrackTintColor={colors.primary}
          maximumTrackTintColor={colors.border}
          accessibilityLabel="Volume alarm"
        />

        <AppPressable style={styles.testButton} onPress={handleTestAlarm} disabled={saving}>
          <Text style={styles.testButtonText}>Tes Alarm Latar Belakang (15 detik)</Text>
        </AppPressable>

        <AppPressable style={styles.testButton} onPress={() => Linking.openSettings()} disabled={saving}>
          <Text style={styles.testButtonText}>Buka Pengaturan Aplikasi</Text>
        </AppPressable>

        <Text style={styles.hint}>
          Alarm berbunyi memakai nada dan persentase volume di atas, baik aplikasi terbuka maupun tertutup.
          Kerasnya mengikuti volume Alarm HP. Ketuk Matikan untuk menghentikannya.
        </Text>
        <Text style={styles.hint}>
          Kalau alarm pernah tidak berbunyi, buka Pengaturan Aplikasi lalu izinkan aplikasi berjalan di latar
          belakang (Baterai: tanpa batasan / jangan optimalkan). Sebagian HP mematikan aplikasi latar belakang
          demi hemat baterai, dan itu ikut mematikan alarm.
        </Text>

        {saving && <Text style={styles.saving} accessibilityLiveRegion="polite">Menyimpan...</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  heading: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
    marginBottom: 12,
  },
  volumeLabel: {
    marginTop: 24,
  },
  permissionWarning: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 14,
    minHeight: 72,
    justifyContent: 'center',
    padding: 16,
    marginBottom: 24,
  },
  permissionWarningTitle: {
    color: colors.danger,
    fontSize: 15,
    fontWeight: '800',
  },
  permissionWarningText: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 3,
  },
  soundRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    marginBottom: 8,
    minHeight: 56,
  },
  soundRowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryBg,
  },
  soundLabel: {
    flex: 1,
    minWidth: 0,
    marginRight: 12,
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  soundLabelActive: {
    color: colors.primary,
  },
  checkmark: {
    color: colors.primary,
    fontWeight: '700',
    fontSize: 16,
  },
  changeCustom: {
    color: colors.primary,
    fontWeight: '600',
  },
  changeButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    marginBottom: 8,
  },
  testButton: {
    marginTop: 20,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
  },
  testButtonText: {
    color: colors.text,
    fontWeight: '600',
  },
  hint: {
    marginTop: 16,
    fontSize: 14,
    color: colors.textDim,
    lineHeight: 21,
  },
  saving: {
    marginTop: 12,
    color: colors.textDim,
    fontSize: 13,
  },
});
