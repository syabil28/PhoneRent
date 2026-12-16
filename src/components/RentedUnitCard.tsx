import { memo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import type { RentalSession, Unit } from '../types/models';
import { estimatedEndTime, remainingMinutes } from '../utils/billing';
import { formatTimeOfDay } from '../utils/format';
import { colors } from '../theme/colors';
import CountdownTimer from './CountdownTimer';
import AppPressable from './AppPressable';
import { CheckSquareIcon, ClockPlusIcon, EditIcon, PauseIcon, SwapIcon } from './AppIcons';

interface RentedUnitCardProps {
  unit: Unit;
  session: RentalSession;
  onPause: () => Promise<void>;
  onFinish: () => Promise<void>;
  onExtend: () => void;
  onSwap: () => void;
  onRename: () => void;
  groupSize: number;
}

function RentedUnitCard({
  unit,
  session,
  onPause,
  onFinish,
  onExtend,
  onSwap,
  onRename,
  groupSize,
}: RentedUnitCardProps) {
  const [busy, setBusy] = useState(false);
  const now = Date.now();
  const endTime = estimatedEndTime(session, now);
  const isOvertime = remainingMinutes(session, now) <= 0;

  function handlePause() {
    setBusy(true);
    onPause().finally(() => setBusy(false));
  }

  function handleFinish() {
    Alert.alert('Selesaikan sewa?', `Sesi ${unit.name} atas nama ${session.customerName} akan ditutup.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Selesaikan',
        style: 'destructive',
        onPress: () => {
          setBusy(true);
          onFinish().finally(() => setBusy(false));
        },
      },
    ]);
  }

  return (
    <View style={[styles.card, isOvertime && styles.cardOvertime]}>
      <View style={styles.topRow}>
        <View style={styles.copyCol}>
          <View style={styles.titleRow}>
            <Text style={styles.customerName} numberOfLines={1}>
              {session.customerName}
            </Text>
            <View style={styles.unitBadge}>
              <Text style={styles.unitBadgeText}>{unit.name}</Text>
            </View>
            {groupSize > 1 ? (
              <View style={styles.groupBadge}>
                <Text style={styles.groupBadgeText}>Grup · {groupSize}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.endLabel}>
            {unit.category} · Selesai {formatTimeOfDay(endTime)}
          </Text>
        </View>

        <CountdownTimer session={session} style={styles.countdown} overtimeStyle={styles.countdownOvertime} />
      </View>

      <View style={styles.iconActions}>
        <AppPressable
          style={styles.iconBtn}
          onPress={onExtend}
          disabled={busy}
          accessibilityLabel={`Tambah durasi ${session.customerName}`}
        >
          <ClockPlusIcon color={colors.primary} size={19} />
          <Text style={[styles.iconLabel, styles.iconLabelPrimary]}>Durasi</Text>
        </AppPressable>

        <AppPressable
          style={[styles.iconBtn, styles.iconBtnWarning]}
          onPress={handlePause}
          disabled={busy}
          accessibilityLabel={`Jeda ${session.customerName}`}
        >
          <PauseIcon color={colors.warning} size={19} />
          <Text style={[styles.iconLabel, styles.iconLabelWarning]}>Jeda</Text>
        </AppPressable>

        <AppPressable
          style={styles.iconBtn}
          onPress={onSwap}
          disabled={busy}
          accessibilityLabel={`Ganti unit ${unit.name}`}
        >
          <SwapIcon color={colors.active} size={19} />
          <Text style={[styles.iconLabel, styles.iconLabelActive]}>Ganti</Text>
        </AppPressable>

        <AppPressable
          style={styles.iconBtn}
          onPress={onRename}
          disabled={busy}
          accessibilityLabel={`Ubah nama ${session.customerName}`}
        >
          <EditIcon color={colors.text} size={19} />
          <Text style={styles.iconLabel}>Nama</Text>
        </AppPressable>

        <AppPressable
          style={[styles.iconBtn, isOvertime ? styles.iconBtnDangerSolid : styles.iconBtnDanger]}
          onPress={handleFinish}
          disabled={busy}
          accessibilityLabel={`Selesaikan sewa ${unit.name}`}
        >
          <CheckSquareIcon color={isOvertime ? colors.onPrimary : colors.danger} size={19} />
          <Text style={[styles.iconLabel, isOvertime ? styles.iconLabelOnDanger : styles.iconLabelDanger]}>
            Selesai
          </Text>
        </AppPressable>
      </View>
    </View>
  );
}

export default memo(RentedUnitCard);

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  cardOvertime: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerSurface,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  copyCol: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  customerName: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.text,
  },
  unitBadge: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  unitBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textDim,
  },
  groupBadge: {
    backgroundColor: colors.activeBg,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  groupBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.active,
  },
  endLabel: {
    fontSize: 13,
    color: colors.textDim,
    marginTop: 4,
  },
  countdown: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.active,
    fontVariant: ['tabular-nums'],
  },
  countdownOvertime: {
    color: colors.danger,
  },
  iconActions: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 12,
  },
  iconBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: 10,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    gap: 3,
  },
  iconBtnWarning: {
    backgroundColor: colors.warningSurface,
    borderColor: colors.warningBg,
  },
  iconBtnDanger: {
    backgroundColor: colors.dangerSurface,
    borderColor: colors.dangerBg,
  },
  iconBtnDangerSolid: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
  iconLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textDim,
  },
  iconLabelPrimary: {
    color: colors.primary,
  },
  iconLabelWarning: {
    color: colors.warning,
  },
  iconLabelActive: {
    color: colors.active,
  },
  iconLabelDanger: {
    color: colors.danger,
  },
  iconLabelOnDanger: {
    color: colors.onPrimary,
    fontWeight: '800',
  },
});
