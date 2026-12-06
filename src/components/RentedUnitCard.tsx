import { memo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import type { RentalSession, Unit } from '../types/models';
import { estimatedEndTime, remainingMinutes } from '../utils/billing';
import { formatTimeOfDay } from '../utils/format';
import { colors } from '../theme/colors';
import CountdownTimer from './CountdownTimer';
import AppPressable from './AppPressable';
import { DotsIcon } from './AppIcons';

interface RentedUnitCardProps {
  unit: Unit;
  session: RentalSession;
  onFinish: () => Promise<void>;
  onExtend: () => void;
  onOpenMenu: () => void;
  groupSize: number;
}

function RentedUnitCard({ unit, session, onFinish, onExtend, onOpenMenu, groupSize }: RentedUnitCardProps) {
  const [busy, setBusy] = useState(false);
  const now = Date.now();
  const endTime = estimatedEndTime(session, now);
  const isOvertime = remainingMinutes(session, now) <= 0;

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
      <AppPressable
        style={styles.topTapArea}
        onPress={onOpenMenu}
        disabled={busy}
        accessibilityLabel={`Kelola sesi ${session.customerName} di ${unit.name}`}
      >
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
                <Text style={styles.groupBadgeText}>Grup · {groupSize} unit</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.endLabel}>
            {unit.category} · Estimasi selesai {formatTimeOfDay(endTime)}
          </Text>
        </View>

        <CountdownTimer session={session} style={styles.countdown} overtimeStyle={styles.countdownOvertime} />
      </AppPressable>

      <View style={styles.actions}>
        <AppPressable style={styles.extendButton} onPress={onExtend} disabled={busy}>
          <Text style={styles.extendText}>+ Durasi</Text>
        </AppPressable>
        <AppPressable
          style={[styles.finishButton, isOvertime && styles.finishButtonOvertime]}
          onPress={handleFinish}
          disabled={busy}
        >
          <Text style={[styles.finishText, isOvertime && styles.finishTextOvertime]}>Selesai</Text>
        </AppPressable>
        <AppPressable
          style={styles.menuButton}
          onPress={onOpenMenu}
          disabled={busy}
          accessibilityLabel={`Aksi lainnya untuk ${session.customerName}`}
        >
          <DotsIcon color={colors.textDim} size={18} />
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
  topTapArea: {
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
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  extendButton: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 10,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  extendText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  finishButton: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 10,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  finishButtonOvertime: {
    backgroundColor: colors.danger,
  },
  finishText: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: '700',
  },
  finishTextOvertime: {
    color: colors.onPrimary,
    fontWeight: '800',
  },
  menuButton: {
    width: 44,
    minHeight: 44,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
