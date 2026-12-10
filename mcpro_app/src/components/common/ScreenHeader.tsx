import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, layout, spacing, typography } from '../../theme/tokens';
import { IconButton } from './IconButton';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  action?: React.ReactNode;
}

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  action,
}: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
      {onBack ? (
        <IconButton icon="arrow-left" label="Kembali" onPress={onBack} />
      ) : null}
      <View style={styles.copy}>
        <Text
          accessibilityRole="header"
          style={onBack ? styles.detailTitle : styles.title}
        >
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: layout.contentWidth,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: layout.gutter,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  copy: {
    flex: 1,
  },
  title: {
    ...typography.hero,
    color: colors.textPrimary,
  },
  detailTitle: {
    ...typography.h1,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: spacing.xxs,
  },
});
