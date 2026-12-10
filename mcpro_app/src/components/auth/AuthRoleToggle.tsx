import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { UserRole } from '../../types/models';
import { AppIcon } from '../common/AppIcon';
import { authColors } from './authTheme';

export const authRoles = {
  buyer: {
    label: 'Pemilik Unit',
    description: 'Pantau unit',
    icon: 'home-outline',
  },
  field_supervisor: {
    label: 'Tim Lapangan',
    description: 'Kelola progres',
    icon: 'hard-hat',
  },
} satisfies Record<
  UserRole,
  { label: string; description: string; icon: string }
>;

interface AuthRoleToggleProps {
  role: UserRole;
  disabled: boolean;
  onSelectRole: (role: UserRole) => void;
}

export const AuthRoleToggle: React.FC<AuthRoleToggleProps> = ({
  role,
  disabled,
  onSelectRole,
}) => {
  const { fontScale } = useWindowDimensions();

  return (
    <View>
      <Text style={styles.label}>Jenis akses</Text>
      <View
        accessibilityRole="radiogroup"
        style={[styles.options, fontScale > 1.3 && styles.stacked]}
      >
        {(['buyer', 'field_supervisor'] as const).map(value => {
          const option = authRoles[value];
          const checked = role === value;

          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked, disabled }}
              accessibilityLabel={option.label}
              accessibilityHint={option.description}
              disabled={disabled}
              onPress={() => onSelectRole(value)}
              style={({ pressed }) => [
                styles.option,
                checked && styles.selected,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.optionTop}>
                <View style={[styles.icon, checked && styles.selectedIcon]}>
                  <AppIcon
                    name={option.icon}
                    size={21}
                    color={authColors.green}
                  />
                </View>
                <View style={[styles.radio, checked && styles.selectedRadio]}>
                  {checked && (
                    <AppIcon
                      name="check"
                      size={12}
                      color={authColors.surface}
                    />
                  )}
                </View>
              </View>
              <Text style={styles.optionLabel}>{option.label}</Text>
              <Text style={styles.optionDescription}>{option.description}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  label: {
    color: authColors.ink,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  options: { flexDirection: 'row', gap: 10 },
  stacked: { flexDirection: 'column' },
  option: {
    flex: 1,
    minWidth: 0,
    gap: 3,
    padding: 11,
    borderWidth: 1,
    borderRadius: 14,
    borderColor: authColors.border,
    backgroundColor: authColors.field,
  },
  selected: {
    borderColor: authColors.green,
    backgroundColor: authColors.greenSoft,
  },
  pressed: { opacity: 0.75 },
  optionTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: authColors.disabled,
  },
  selectedIcon: { backgroundColor: authColors.greenTint },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#89978E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedRadio: {
    backgroundColor: authColors.green,
    borderColor: authColors.green,
  },
  optionLabel: { color: authColors.ink, fontSize: 14, fontWeight: '700' },
  optionDescription: { color: authColors.muted, fontSize: 12 },
});
