import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { UserProfile } from '../../types/models';
import { moderateScale, scale } from '../../utils/responsive';
import { SurfaceCard } from '../common/SurfaceCard';
import { StatusBadge } from '../common/StatusBadge';

interface ProfileSummaryCardProps {
  user: UserProfile;
}

export function ProfileSummaryCard({ user }: ProfileSummaryCardProps) {
  return (
    <SurfaceCard variant="elevated" style={styles.card}>
      <View style={styles.row}>
        <View style={styles.avatar}>
          <Text style={styles.initials}>{user.avatarInitials}</Text>
        </View>
        <View style={styles.info}>
          <StatusBadge
            label={user.role === 'buyer' ? 'Pembeli' : 'Tim lapangan'}
            tone="gold"
          />
          <Text style={styles.name}>{user.name}</Text>
          <Text style={styles.email}>{user.email}</Text>
          <Text style={styles.scope}>{user.projectScope}</Text>
        </View>
      </View>
    </SurfaceCard>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: scale(60),
    height: scale(60),
    borderRadius: radius.pill,
    backgroundColor: colors.brandGoldSoft,
    borderWidth: 1.5,
    borderColor: colors.brandGold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    fontSize: moderateScale(20),
    fontWeight: '800',
    color: colors.brandGold,
  },
  info: {
    flex: 1,
  },
  name: {
    ...typography.h2,
    fontSize: moderateScale(17),
    color: colors.textPrimary,
    marginTop: 5,
  },
  email: {
    fontSize: moderateScale(12),
    color: colors.textSecondary,
    marginTop: 2,
  },
  scope: {
    fontSize: moderateScale(11.5),
    color: colors.textMuted,
    marginTop: 2,
  },
});
