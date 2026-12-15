import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { authColors } from './authTheme';

export const OTP_LENGTH = 6;

interface AuthCodeInputProps {
  value: string;
  editable: boolean;
  invalid: boolean;
  onChangeText: (value: string) => void;
  onSubmit: () => void;
}

export const AuthCodeInput: React.FC<AuthCodeInputProps> = ({
  value,
  editable,
  invalid,
  onChangeText,
  onSubmit,
}) => {
  const [focused, setFocused] = useState(false);
  const activeIndex = Math.min(value.length, OTP_LENGTH - 1);

  return (
    <View>
      <TextInput
        accessibilityLabel={`Kode verifikasi ${OTP_LENGTH} digit`}
        placeholder="000000"
        placeholderTextColor={authColors.muted}
        autoCapitalize="none"
        autoComplete="one-time-code"
        autoCorrect={false}
        caretHidden
        editable={editable}
        keyboardType="number-pad"
        returnKeyType="go"
        submitBehavior="submit"
        underlineColorAndroid="transparent"
        value={value}
        onBlur={() => setFocused(false)}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onSubmitEditing={onSubmit}
        style={StyleSheet.absoluteFill}
      />
      {/* Use one native input for autofill and paste. The boxes only display its value. */}
      <View
        style={styles.cells}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {Array.from({ length: OTP_LENGTH }, (_, index) => (
          <View
            key={index}
            style={[
              styles.cell,
              value[index] && styles.filled,
              focused && index === activeIndex && styles.focused,
              invalid && styles.invalid,
            ]}
          >
            <Text style={styles.digit}>{value[index] ?? '–'}</Text>
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  cells: { flexDirection: 'row', gap: 6, backgroundColor: authColors.surface },
  cell: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: authColors.border,
    backgroundColor: authColors.field,
    borderRadius: 10,
  },
  filled: { backgroundColor: authColors.greenSoft },
  focused: {
    borderColor: authColors.green,
    backgroundColor: authColors.surface,
  },
  invalid: { borderColor: authColors.error },
  digit: {
    color: authColors.ink,
    fontSize: 20,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
