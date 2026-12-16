import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, StyleSheet, Text, TextInput, View } from 'react-native';
import { renameCustomer } from '../db/sessions.repo';
import type { RentalSession } from '../types/models';
import { colors } from '../theme/colors';
import AppPressable from './AppPressable';

interface RenameModalProps {
  /** Sesi yang namanya diubah. null berarti jendela tertutup. */
  session: RentalSession | null;
  onClose: () => void;
}

export default function RenameModal({ session, onClose }: RenameModalProps) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (session) setName(session.customerName);
  }, [session]);

  async function handleSave() {
    if (!session) return;
    setSaving(true);
    try {
      await renameCustomer(session.id, name);
      onClose();
    } catch (e) {
      Alert.alert('Gagal mengubah nama', String((e as Error).message ?? e));
    } finally {
      setSaving(false);
    }
  }

  const canSave = name.trim().length > 0 && !saving;

  return (
    <Modal visible={session != null} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior="padding">
        <View style={styles.box}>
          <Text style={styles.title}>Ubah nama penyewa</Text>
          {session?.groupId != null ? (
            <Text style={styles.note}>Berlaku untuk semua perangkat dalam sewa ini.</Text>
          ) : null}
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            autoFocus
            selectTextOnFocus
            maxLength={60}
            accessibilityLabel="Nama penyewa"
            returnKeyType="done"
            onSubmitEditing={() => canSave && handleSave()}
          />
          <View style={styles.actions}>
            <AppPressable style={styles.cancel} onPress={onClose} disabled={saving}>
              <Text style={styles.cancelText}>Batal</Text>
            </AppPressable>
            <AppPressable style={styles.save} onPress={handleSave} disabled={!canSave}>
              <Text style={styles.saveText}>{saving ? 'Menyimpan...' : 'Simpan'}</Text>
            </AppPressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 24 },
  box: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  title: { color: colors.text, fontSize: 18, fontWeight: '800' },
  note: { color: colors.textDim, fontSize: 13, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    minHeight: 52,
    paddingHorizontal: 14,
    fontSize: 16,
    backgroundColor: colors.input,
    color: colors.text,
    marginTop: 14,
  },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancel: {
    flex: 1,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { color: colors.text, fontWeight: '700' },
  save: { flex: 1, minHeight: 48, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: colors.onPrimary, fontWeight: '800' },
});
