import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, layout, radius, spacing } from '../../theme/tokens';
import { AppIcon } from './AppIcon';

export interface TabBarItem<T extends string> {
  key: T;
  label: string;
  icon: string;
  activeIcon?: string;
  badgeCount?: number;
}

interface AppTabBarProps<T extends string> {
  items: readonly TabBarItem<T>[];
  activeKey: T;
  onSelect: (key: T) => void;
}

export function AppTabBar<T extends string>({
  items,
  activeKey,
  onSelect,
}: AppTabBarProps<T>) {
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.outer,
        { paddingBottom: Math.max(insets.bottom, spacing.xs) },
      ]}
    >
      <View accessibilityRole="tablist" style={styles.bar}>
        {items.map(item => {
          const active = item.key === activeKey;
          const count = item.badgeCount ?? 0;
          const icon = active ? item.activeIcon ?? item.icon : item.icon;

          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={
                count ? `${item.label}, ${count} item menunggu` : item.label
              }
              onPress={() => onSelect(item.key)}
              style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
            >
              <View style={[styles.iconWrap, active && styles.activeIconWrap]}>
                <AppIcon
                  name={icon}
                  size={23}
                  color={active ? colors.brandTeal : colors.textMuted}
                />
                {count > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {count > 99 ? '99+' : count}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.label, active && styles.activeLabel]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.xxs,
  },
  bar: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: layout.contentWidth,
    flexDirection: 'row',
    paddingHorizontal: spacing.xs,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    minHeight: 57,
    paddingVertical: spacing.xxs,
  },
  pressed: {
    opacity: 0.68,
  },
  iconWrap: {
    minWidth: 48,
    height: 29,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeIconWrap: {
    backgroundColor: colors.brandTealSoft,
  },
  label: {
    paddingTop: 2,
    paddingHorizontal: 2,
    fontSize: 11,
    color: colors.textMuted,
    fontWeight: '600',
    textAlign: 'center',
  },
  activeLabel: {
    color: colors.brandTeal,
    fontWeight: '800',
  },
  badge: {
    position: 'absolute',
    top: 0,
    right: 0,
    minWidth: 15,
    minHeight: 15,
    borderRadius: radius.pill,
    backgroundColor: colors.warning,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.textInverse,
  },
});
