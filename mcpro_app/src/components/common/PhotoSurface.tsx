import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { fileRequest } from '../../services/apiClient';
import { colors, spacing, typography } from '../../theme/tokens';
import { AppIcon } from './AppIcon';

interface PhotoSurfaceProps {
  uri: string;
  label?: string;
  icon?: string;
  fit?: 'cover' | 'contain';
  inverse?: boolean;
}

export function PhotoSurface({
  uri,
  label,
  icon = 'image-outline',
  fit = 'cover',
  inverse,
}: PhotoSurfaceProps) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  let source;
  try {
    if (uri && uri !== failedUri)
      source = uri.startsWith('file:') ? { uri } : fileRequest(uri);
  } catch {
    // Use the same fallback as an unavailable image.
  }
  const fallbackColor = inverse ? colors.heroMuted : colors.textMuted;

  return (
    <View style={[styles.frame, inverse && styles.inverse]}>
      {!source ? (
        <View style={styles.fallback}>
          <AppIcon name={icon} size={27} color={fallbackColor} />
          {label ? (
            <Text style={[styles.fallbackText, { color: fallbackColor }]}>
              Foto tidak tersedia
            </Text>
          ) : null}
        </View>
      ) : (
        <Image
          key={uri}
          source={source}
          style={styles.photo}
          resizeMode={fit}
          onError={() => setFailedUri(uri)}
          accessibilityLabel={label}
          accessible={Boolean(label)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    flex: 1,
    width: '100%',
    backgroundColor: colors.surfaceMuted,
  },
  photo: { flex: 1, width: '100%' },
  inverse: {
    backgroundColor: colors.hero,
  },
  fallback: {
    flex: 1,
    gap: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackText: {
    ...typography.caption,
  },
});
