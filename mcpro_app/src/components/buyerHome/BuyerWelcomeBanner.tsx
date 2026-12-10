import React from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { AppButton } from '../common/AppButton';
import { hotToast } from '../common/HotToast';
import { ProgressBar } from '../common/ProgressBar';

const residencePhoto = require('../../assets/auth-townhouse.jpg');

interface BuyerWelcomeBannerProps {
  name: string;
  unitCount: number;
  avgProgress: number;
  marketingWhatsapp?: string;
  onOpenVisitModal: () => void;
}

export function BuyerWelcomeBanner({
  name,
  unitCount,
  avgProgress,
  marketingWhatsapp,
  onOpenVisitModal,
}: BuyerWelcomeBannerProps) {
  const handleWhatsApp = async () => {
    if (!marketingWhatsapp) return;

    const phone = marketingWhatsapp.replace(/\D/g, '');
    const message = encodeURIComponent(
      `Halo Marketing Midland Properti, saya ${name} ingin menanyakan progres unit saya.`,
    );

    try {
      await Linking.openURL(`https://wa.me/${phone}?text=${message}`);
    } catch {
      hotToast.info('Kontak WhatsApp Marketing', `Nomor WhatsApp +${phone}`);
    }
  };

  return (
    <View style={styles.banner}>
      <View style={styles.hero}>
        <Image
          source={residencePhoto}
          style={styles.image}
          resizeMode="cover"
          accessible={false}
        />
        <View style={styles.tint} />
        <View style={styles.copy}>
          <Text style={styles.brand}>MIDLAND PROPERTI</Text>
          <Text style={styles.title}>Halo, {name}</Text>
          {unitCount > 0 && (
            <View style={styles.progress}>
              <View style={styles.progressCopy}>
                <Text style={styles.progressLabel}>
                  {unitCount > 1 ? 'Rata-rata progres' : 'Progres pembangunan'}
                </Text>
                <Text style={styles.percent}>{avgProgress}%</Text>
              </View>
              <ProgressBar value={avgProgress} tone="inverse" />
            </View>
          )}
        </View>
      </View>

      {unitCount > 0 && (
        <View style={styles.actions}>
          <AppButton
            label="Jadwalkan kunjungan"
            icon="calendar-clock"
            onPress={onOpenVisitModal}
            compact
            style={styles.action}
          />
          {marketingWhatsapp ? (
            <AppButton
              label="Marketing"
              icon="whatsapp"
              variant="secondary"
              onPress={handleWhatsApp}
              compact
              style={styles.action}
            />
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginBottom: spacing.xl,
  },
  hero: {
    backgroundColor: colors.hero,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  image: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  tint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(10, 42, 29, 0.78)',
  },
  copy: {
    padding: spacing.lg,
  },
  brand: {
    ...typography.micro,
    color: colors.goldOnDark,
    fontWeight: '800',
    letterSpacing: 1.4,
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.h1,
    color: colors.textInverse,
  },
  progress: {
    marginTop: spacing.lg,
    gap: spacing.xs,
  },
  progressCopy: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.xxs,
  },
  progressLabel: {
    ...typography.bodyMedium,
    color: colors.heroMuted,
  },
  percent: {
    ...typography.h2,
    color: colors.textInverse,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  action: {
    flexGrow: 1,
  },
});
