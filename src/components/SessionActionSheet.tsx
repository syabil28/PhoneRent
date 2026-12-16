import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import type { RentalSession, Unit } from '../types/models';
import { remainingMinutes } from '../utils/billing';
import { formatDuration, formatRupiah } from '../utils/format';
import { colors } from '../theme/colors';
import CountdownTimer from './CountdownTimer';
import AppPressable from './AppPressable';

interface SessionActionSheetProps {
  visible: boolean;
  session: RentalSession | null;
  unit: Unit | null;
  groupSize?: number;
  busy?: boolean;
  onClose: () => void;
  onExtend?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onSwap?: () => void;
  onRename?: () => void;
  onFinish?: () => void;
  onActivateBooking?: () => void;
  onCancelBooking?: () => void;
}

export default function SessionActionSheet({
  visible,
  session,
  unit,
  groupSize = 1,
  busy = false,
  onClose,
  onExtend,
  onPause,
  onResume,
  onSwap,
  onRename,
  onFinish,
  onActivateBooking,
  onCancelBooking,
}: SessionActionSheetProps) {
  if (!session) return null;

  const isActive = session.status === 'active';
  const isPaused = session.status === 'paused';
  const isBooked = session.status === 'booked';
  const isOvertime = isActive && remainingMinutes(session, Date.now()) <= 0;

  const badgeStyle = isOvertime
    ? styles.badgeDanger
    : isActive
      ? styles.badgeActive
      : styles.badgeWarning;
  const badgeTextStyle = isOvertime
    ? styles.badgeTextDanger
    : isActive
      ? styles.badgeTextActive
      : styles.badgeTextWarning;
  const badgeLabel = isOvertime
    ? 'Waktu Habis'
    : isActive
      ? 'Berjalan'
      : isPaused
        ? 'Dijeda'
        : 'Dipesan';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Tutup panel" />
        <View style={styles.sheet}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <View style={styles.nameRow}>
                <Text style={styles.customerName} numberOfLines={1}>
                  {session.customerName}
                </Text>
                <View style={[styles.badge, badgeStyle]}>
                  <Text style={[styles.badgeText, badgeTextStyle]}>{badgeLabel}</Text>
                </View>
              </View>
              <Text style={styles.meta}>
                {unit ? `${unit.name} (${unit.category})` : `Unit #${session.unitId}`}
                {unit ? ` · ${formatRupiah(unit.hourlyRate)}/jam` : ''}
                {groupSize > 1 ? ` · Grup ${groupSize} unit` : ''}
              </Text>
            </View>

            <View style={styles.rightCol}>
              {isActive ? (
                <CountdownTimer
                  session={session}
                  style={styles.countdown}
                  overtimeStyle={styles.countdownOvertime}
                />
              ) : isPaused ? (
                <Text style={styles.pausedRemaining}>
                  Sisa {formatDuration(Math.max(0, remainingMinutes(session, Date.now())))}
                </Text>
              ) : (
                <Text style={styles.bookedAmount}>{formatRupiah(session.plannedAmount ?? 0)}</Text>
              )}
              <Text style={styles.totalLabel}>
                {isBooked
                  ? `${formatDuration(session.plannedMinutes ?? 0)} · lunas`
                  : `Total ${formatRupiah(session.plannedAmount ?? 0)}`}
              </Text>
            </View>
          </View>

          {isActive ? (
            <>
              <View style={styles.grid}>
                {onExtend ? (
                  <AppPressable style={styles.gridBtn} onPress={onExtend} disabled={busy}>
                    <Text style={styles.gridBtnText}>+ Tambah Durasi</Text>
                  </AppPressable>
                ) : null}
                {onPause ? (
                  <AppPressable style={[styles.gridBtn, styles.gridBtnWarning]} onPress={onPause} disabled={busy}>
                    <Text style={[styles.gridBtnText, styles.gridBtnTextWarning]}>Jeda</Text>
                  </AppPressable>
                ) : null}
                {onSwap ? (
                  <AppPressable style={styles.gridBtn} onPress={onSwap} disabled={busy}>
                    <Text style={styles.gridBtnText}>Ganti Unit</Text>
                  </AppPressable>
                ) : null}
                {onRename ? (
                  <AppPressable style={styles.gridBtn} onPress={onRename} disabled={busy}>
                    <Text style={styles.gridBtnText}>Ubah Nama Penyewa</Text>
                  </AppPressable>
                ) : null}
              </View>
              {onFinish ? (
                <AppPressable style={styles.dangerBtn} onPress={onFinish} disabled={busy}>
                  <Text style={styles.dangerBtnText}>Selesaikan Sewa</Text>
                </AppPressable>
              ) : null}
            </>
          ) : null}

          {isPaused ? (
            <>
              <View style={styles.grid}>
                {onResume ? (
                  <AppPressable style={[styles.gridBtn, styles.gridBtnPrimary]} onPress={onResume} disabled={busy}>
                    <Text style={[styles.gridBtnText, styles.gridBtnTextPrimary]}>Lanjutkan</Text>
                  </AppPressable>
                ) : null}
                {onExtend ? (
                  <AppPressable style={styles.gridBtn} onPress={onExtend} disabled={busy}>
                    <Text style={styles.gridBtnText}>+ Tambah Durasi</Text>
                  </AppPressable>
                ) : null}
                {onSwap ? (
                  <AppPressable style={styles.gridBtn} onPress={onSwap} disabled={busy}>
                    <Text style={styles.gridBtnText}>Ganti Unit</Text>
                  </AppPressable>
                ) : null}
                {onRename ? (
                  <AppPressable style={styles.gridBtn} onPress={onRename} disabled={busy}>
                    <Text style={styles.gridBtnText}>Ubah Nama Penyewa</Text>
                  </AppPressable>
                ) : null}
              </View>
              {onFinish ? (
                <AppPressable style={styles.dangerBtn} onPress={onFinish} disabled={busy}>
                  <Text style={styles.dangerBtnText}>Selesaikan Sewa</Text>
                </AppPressable>
              ) : null}
            </>
          ) : null}

          {isBooked ? (
            <>
              <View style={styles.grid}>
                {onActivateBooking ? (
                  <AppPressable
                    style={[styles.gridBtn, styles.gridBtnPrimary]}
                    onPress={onActivateBooking}
                    disabled={busy}
                  >
                    <Text style={[styles.gridBtnText, styles.gridBtnTextPrimary]}>Mulai Sekarang</Text>
                  </AppPressable>
                ) : null}
                {onRename ? (
                  <AppPressable style={styles.gridBtn} onPress={onRename} disabled={busy}>
                    <Text style={styles.gridBtnText}>Ubah Nama Penyewa</Text>
                  </AppPressable>
                ) : null}
              </View>
              {onCancelBooking ? (
                <AppPressable style={styles.dangerBtn} onPress={onCancelBooking} disabled={busy}>
                  <Text style={styles.dangerBtnText}>Batalkan Booking</Text>
                </AppPressable>
              ) : null}
            </>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.68)',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 99,
    backgroundColor: colors.borderSubtle,
    alignSelf: 'center',
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 18,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  customerName: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.text,
  },
  badge: {
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeActive: {
    backgroundColor: colors.activeBg,
  },
  badgeWarning: {
    backgroundColor: colors.warningBg,
  },
  badgeDanger: {
    backgroundColor: colors.dangerBg,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  badgeTextActive: {
    color: colors.active,
  },
  badgeTextWarning: {
    color: colors.warning,
  },
  badgeTextDanger: {
    color: colors.danger,
  },
  meta: {
    fontSize: 13,
    color: colors.textDim,
    marginTop: 4,
  },
  rightCol: {
    alignItems: 'flex-end',
  },
  countdown: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.active,
    fontVariant: ['tabular-nums'],
  },
  countdownOvertime: {
    color: colors.danger,
  },
  pausedRemaining: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.warning,
  },
  bookedAmount: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.warning,
  },
  totalLabel: {
    fontSize: 12,
    color: colors.textDim,
    marginTop: 2,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  gridBtn: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  gridBtnWarning: {
    backgroundColor: colors.warningBg,
    borderColor: colors.warning,
  },
  gridBtnPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  gridBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  gridBtnTextWarning: {
    color: colors.warning,
  },
  gridBtnTextPrimary: {
    color: colors.onPrimary,
    fontWeight: '800',
  },
  dangerBtn: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  dangerBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.danger,
  },
});
