import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { AppNotification } from '../../types/models';
import { formatDateId } from '../../utils/formatters';
import { moderateScale, scale } from '../../utils/responsive';
import { AppIcon } from '../common/AppIcon';
import { SurfaceCard } from '../common/SurfaceCard';

interface NotificationCardProps {
  item: AppNotification;
}

const ICON_MAP: Record<AppNotification['category'], string> = {
  progress: 'chart-timeline-variant',
  announcement: 'bullhorn-outline',
  approval: 'shield-check-outline',
  ticket: 'ticket-confirmation-outline',
  handover: 'key-variant',
};

export const NotificationCard: React.FC<NotificationCardProps> = ({ item }) => {
  return (
    <SurfaceCard variant={item.read ? 'default' : 'accent'} style={styles.card}>
      <View style={styles.row}>
        <View style={styles.iconWrap}>
          <AppIcon
            name={ICON_MAP[item.category]}
            size={20}
            color={item.read ? colors.textSecondary : colors.brandGold}
          />
        </View>
        <View style={styles.col}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{item.title}</Text>
            {!item.read ? <View style={styles.unreadDot} /> : null}
          </View>
          <Text style={styles.body}>{item.body}</Text>
          <Text style={styles.date}>{formatDateId(item.createdAt)}</Text>
        </View>
      </View>
    </SurfaceCard>
  );
};

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  iconWrap: {
    width: scale(38),
    height: scale(38),
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  col: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    ...typography.h3,
    fontSize: moderateScale(13.5),
    color: colors.textPrimary,
    flex: 1,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.brandGold,
  },
  body: {
    ...typography.body,
    fontSize: moderateScale(12.5),
    color: colors.textSecondary,
    marginTop: 4,
  },
  date: {
    fontSize: moderateScale(11),
    color: colors.textMuted,
    marginTop: 6,
  },
});
