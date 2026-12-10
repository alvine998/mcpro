import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';

interface ChoiceGroupProps<T extends string | number> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
  horizontal?: boolean;
  segmented?: boolean;
}

export function ChoiceGroup<T extends string | number>({
  options,
  value,
  onChange,
  label,
  horizontal = false,
  segmented = false,
}: ChoiceGroupProps<T>) {
  const choices = options.map(option => {
    const selected = option.value === value;

    return (
      <Pressable
        key={option.value}
        accessibilityRole={segmented ? 'tab' : 'button'}
        accessibilityState={{ selected }}
        onPress={() => onChange(option.value)}
        style={({ pressed }) => [
          styles.choice,
          segmented && styles.segment,
          selected && styles.selected,
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.caption, selected && styles.selectedCaption]}>
          {option.label}
        </Text>
      </Pressable>
    );
  });

  return (
    <View style={styles.group}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      {horizontal ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.row}
        >
          {choices}
        </ScrollView>
      ) : (
        <View
          accessibilityRole={segmented ? 'tablist' : undefined}
          style={[styles.row, segmented ? styles.segmentedRow : styles.wrap]}
        >
          {choices}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    marginBottom: spacing.md,
  },
  label: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  wrap: {
    flexWrap: 'wrap',
  },
  segmentedRow: {
    padding: spacing.xxs,
    borderRadius: radius.md,
    backgroundColor: colors.canvasSecondary,
  },
  choice: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
  segment: {
    flex: 1,
    borderRadius: radius.sm,
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  selected: {
    backgroundColor: colors.brandTealSoft,
    borderColor: colors.brandTeal,
  },
  pressed: {
    opacity: 0.72,
  },
  caption: {
    ...typography.caption,
    textAlign: 'center',
    color: colors.textSecondary,
    fontWeight: '700',
  },
  selectedCaption: {
    color: colors.brandTeal,
    fontWeight: '800',
  },
});
