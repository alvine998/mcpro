import React, { useState } from 'react';
import {
  KeyboardTypeOptions,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  colors,
  layout,
  radius,
  spacing,
  typography,
} from '../../theme/tokens';
import { moderateScale, verticalScale } from '../../utils/responsive';
import { AppIcon } from './AppIcon';

export interface FormInputProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  helperText?: string;
  icon?: string;
  keyboardType?: KeyboardTypeOptions;
  secureTextEntry?: boolean;
  multiline?: boolean;
  numberOfLines?: number;
  maxLength?: number;
  editable?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
}

export const FormInput: React.FC<FormInputProps> = ({
  label,
  value,
  onChangeText,
  placeholder,
  helperText,
  icon,
  keyboardType = 'default',
  secureTextEntry = false,
  multiline = false,
  numberOfLines = 1,
  maxLength,
  editable = true,
  autoCapitalize = 'sentences',
}) => {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputBox,
          multiline && styles.multilineBox,
          focused && styles.inputBoxFocused,
          !editable && styles.disabledBox,
        ]}
      >
        {icon ? (
          <View style={styles.iconWrap}>
            <AppIcon
              name={icon}
              size={18}
              color={focused ? colors.brandTeal : colors.textMuted}
            />
          </View>
        ) : null}
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={helperText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          secureTextEntry={secureTextEntry}
          multiline={multiline}
          numberOfLines={numberOfLines}
          maxLength={maxLength}
          editable={editable}
          autoCapitalize={autoCapitalize}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={colors.brandTeal}
          style={[styles.input, multiline && styles.multilineInput]}
        />
      </View>
      {helperText ? <Text style={styles.helper}>{helperText}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.sm + 2,
  },
  label: {
    ...typography.caption,
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: 6,
    fontWeight: '600',
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: layout.touchTarget,
    backgroundColor: colors.field,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.sm + 2,
  },
  multilineBox: {
    alignItems: 'flex-start',
    paddingVertical: spacing.xs + 2,
    minHeight: verticalScale(88),
  },
  inputBoxFocused: {
    borderColor: colors.brandTeal,
    backgroundColor: colors.surface,
  },
  disabledBox: {
    opacity: 0.65,
  },
  iconWrap: {
    marginRight: spacing.xs + 2,
    paddingTop: 2,
  },
  input: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: moderateScale(14),
    paddingVertical: spacing.xs,
  },
  multilineInput: {
    textAlignVertical: 'top',
    minHeight: verticalScale(68),
  },
  helper: {
    ...typography.micro,
    fontSize: moderateScale(11),
    color: colors.textMuted,
    marginTop: 5,
    fontWeight: '400',
  },
});
