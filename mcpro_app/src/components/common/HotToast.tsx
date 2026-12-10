import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { moderateScale, scale } from '../../utils/responsive';
import { AppIcon } from './AppIcon';

export type HotToastType = 'success' | 'warning' | 'error' | 'info';

export interface HotToastPayload {
  id: string;
  type: HotToastType;
  title: string;
  message?: string;
  durationMs?: number;
}

type ToastListener = (payload: HotToastPayload) => void;

const listeners = new Set<ToastListener>();

const emitToast = (
  type: HotToastType,
  title: string,
  message?: string,
  durationMs = 3400,
) => {
  const payload: HotToastPayload = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    title,
    message,
    durationMs,
  };
  listeners.forEach(listener => listener(payload));
};

export const hotToast = {
  success: (title: string, message?: string, durationMs?: number) =>
    emitToast('success', title, message, durationMs),
  warning: (title: string, message?: string, durationMs?: number) =>
    emitToast('warning', title, message, durationMs),
  error: (title: string, message?: string, durationMs?: number) =>
    emitToast('error', title, message, durationMs),
  info: (title: string, message?: string, durationMs?: number) =>
    emitToast('info', title, message, durationMs),
  fromApiResponse: (toastType: HotToastType, title: string, message?: string) =>
    emitToast(toastType, title, message),
};

const TOAST_CONFIG: Record<
  HotToastType,
  { icon: string; accent: string; bg: string; border: string }
> = {
  success: {
    icon: 'check-circle-outline',
    accent: colors.success,
    bg: 'rgba(240, 253, 247, 0.96)',
    border: 'rgba(5, 150, 105, 0.38)',
  },
  warning: {
    icon: 'alert-outline',
    accent: colors.warning,
    bg: 'rgba(255, 251, 235, 0.96)',
    border: 'rgba(217, 119, 6, 0.42)',
  },
  error: {
    icon: 'close-circle-outline',
    accent: colors.danger,
    bg: 'rgba(254, 242, 242, 0.96)',
    border: 'rgba(220, 38, 38, 0.42)',
  },
  info: {
    icon: 'information-outline',
    accent: colors.info,
    bg: 'rgba(240, 249, 255, 0.96)',
    border: 'rgba(2, 132, 199, 0.38)',
  },
};

export const HotToastViewport: React.FC = () => {
  const insets = useSafeAreaInsets();
  const [activeToast, setActiveToast] = useState<HotToastPayload | null>(null);
  const translateY = useRef(new Animated.Value(-110)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -110,
        duration: 210,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) setActiveToast(null);
    });
  }, [opacity, translateY]);

  useEffect(() => {
    const handleToast: ToastListener = payload => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setActiveToast(payload);
      translateY.setValue(-100);
      opacity.setValue(0);

      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          tension: 75,
          friction: 11,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();

      timerRef.current = setTimeout(() => {
        dismiss();
      }, payload.durationMs ?? 3400);
    };

    listeners.add(handleToast);
    return () => {
      listeners.delete(handleToast);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [dismiss, opacity, translateY]);

  if (!activeToast) {
    return null;
  }

  const theme = TOAST_CONFIG[activeToast.type];

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrapper, { top: Math.max(insets.top + 8, 18) }]}
    >
      <Animated.View
        style={[
          styles.toastContainer,
          {
            backgroundColor: theme.bg,
            borderColor: theme.border,
            opacity,
            transform: [{ translateY }],
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Menutup pesan"
          accessibilityLiveRegion="polite"
          style={styles.pressable}
          onPress={dismiss}
        >
          <View
            style={[styles.iconBadge, { backgroundColor: `${theme.accent}22` }]}
          >
            <AppIcon name={theme.icon} size={20} color={theme.accent} />
          </View>
          <View style={styles.textCol}>
            <Text style={styles.title} numberOfLines={1}>
              {activeToast.title}
            </Text>
            {activeToast.message ? (
              <Text style={styles.message} numberOfLines={2}>
                {activeToast.message}
              </Text>
            ) : null}
          </View>
          <AppIcon name="close" size={16} color={colors.textMuted} />
        </Pressable>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: scale(14),
    right: scale(14),
    zIndex: 9999,
    elevation: 20,
  },
  toastContainer: {
    borderRadius: radius.md,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 8,
  },
  pressable: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm + 2,
    gap: spacing.sm,
  },
  iconBadge: {
    width: scale(34),
    height: scale(34),
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
  title: {
    ...typography.h3,
    fontSize: moderateScale(13.5),
    color: colors.textPrimary,
  },
  message: {
    ...typography.caption,
    fontSize: moderateScale(12),
    color: colors.textSecondary,
    marginTop: 2,
  },
});
