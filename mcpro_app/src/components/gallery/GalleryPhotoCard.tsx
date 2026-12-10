import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { ProgressMedia } from '../../types/models';
import { formatDateId } from '../../utils/formatters';
import { AppIcon } from '../common/AppIcon';
import { PhotoSurface } from '../common/PhotoSurface';
import { StatusBadge } from '../common/StatusBadge';
import { SurfaceCard } from '../common/SurfaceCard';

interface GalleryPhotoCardProps {
  item: ProgressMedia;
  onOpen: (id: string) => void;
}

const approval = {
  approved: { label: 'Terverifikasi', tone: 'success' },
  pending_pm: { label: 'Menunggu tinjauan', tone: 'warning' },
  revision: { label: 'Perlu revisi', tone: 'danger' },
} as const;

export function GalleryPhotoCard({ item, onOpen }: GalleryPhotoCardProps) {
  const video = item.mediaType === 'video';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={
        video ? 'Membuka video' : 'Membuka tampilan foto penuh'
      }
      onPress={() => onOpen(item.id)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <SurfaceCard noPadding>
        <View style={styles.image}>
          {video ? (
            <View style={styles.video}>
              <AppIcon
                name="play-circle-outline"
                size={44}
                color={colors.brandTeal}
              />
            </View>
          ) : (
            <PhotoSurface uri={item.imageUrl} label={item.caption} />
          )}
          <View style={styles.zoom}>
            <AppIcon name="arrow-expand" size={19} color={colors.textInverse} />
          </View>
        </View>
        <View style={styles.body}>
          <View style={styles.badges}>
            <StatusBadge label={item.unitCode} tone="gold" />
            <StatusBadge {...approval[item.approvalStatus]} />
          </View>
          <Text style={styles.title}>{item.milestoneName}</Text>
          <Text style={styles.caption}>{item.caption}</Text>
          <Text style={styles.meta}>
            {formatDateId(item.takenAt)} · {item.takenTimeWib}
          </Text>
          <Text style={styles.meta}>{item.coordinate.addressLabel}</Text>
        </View>
      </SurfaceCard>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.md },
  pressed: { opacity: 0.78 },
  image: { aspectRatio: 1.85 },
  video: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  zoom: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    padding: spacing.xs,
    backgroundColor: colors.hero,
    borderRadius: radius.sm,
  },
  body: { padding: spacing.md, gap: spacing.xxs },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.xxs,
  },
  title: { ...typography.h3, color: colors.textPrimary },
  caption: { ...typography.body, color: colors.textSecondary },
  meta: { ...typography.caption, color: colors.textMuted },
});
