import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { USE_DUMMY_API } from '../../services/apiClient';
import { UserRole } from '../../types/models';
import { AppIcon } from '../common/AppIcon';
import { AuthCodeInput, OTP_LENGTH } from './AuthCodeInput';
import { authRoles, AuthRoleToggle } from './AuthRoleToggle';
import { authColors } from './authTheme';

export type AuthPendingAction = 'send' | 'resend' | 'verify';
export type AuthFeedback = { message: string; field?: 'email' | 'code' };

interface AuthOtpCardProps {
  role: UserRole;
  email: string;
  otpCode: string;
  otpSent: boolean;
  pendingAction: AuthPendingAction | null;
  feedback: AuthFeedback | null;
  onSelectRole: (role: UserRole) => void;
  onChangeEmail: (value: string) => void;
  onChangeOtp: (value: string) => void;
  onRequestOtp: () => void;
  onVerifyLogin: () => void;
  onBackToEmail: () => void;
}

export const AuthOtpCard: React.FC<AuthOtpCardProps> = ({
  role,
  email,
  otpCode,
  otpSent,
  pendingAction,
  feedback,
  onSelectRole,
  onChangeEmail,
  onChangeOtp,
  onRequestOtp,
  onVerifyLogin,
  onBackToEmail,
}) => {
  const [emailFocused, setEmailFocused] = useState(false);
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const busy = pendingAction !== null;
  const primaryLoading = pendingAction === 'send' || pendingAction === 'verify';
  const primaryDisabled =
    busy || (otpSent ? otpCode.length !== OTP_LENGTH : !email.trim());
  const actionLabel = otpSent
    ? 'Verifikasi dan masuk'
    : 'Kirim kode verifikasi';
  const loadingLabel = otpSent ? 'Memverifikasi…' : 'Mengirim kode…';
  const primaryLabel = primaryLoading ? loadingLabel : actionLabel;

  return (
    <View style={[styles.card, compact && styles.compactCard]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          {otpSent ? 'Verifikasi kode' : 'Masuk ke akun'}
        </Text>
        <Text style={styles.description}>
          {otpSent
            ? `Masukkan ${OTP_LENGTH} digit kode untuk melanjutkan.`
            : 'Gunakan email yang terdaftar untuk menerima kode masuk.'}
        </Text>
      </View>

      {otpSent ? (
        <>
          <View style={styles.recipient}>
            <View
              style={styles.recipientIcon}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <AppIcon
                name="email-check-outline"
                size={22}
                color={authColors.green}
              />
            </View>
            <View style={styles.recipientDetails}>
              <View style={styles.recipientTop}>
                <Text style={[styles.recipientLabel, styles.recipientTitle]}>
                  {USE_DUMMY_API ? 'Email akun' : 'Kode dikirim ke'}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Ubah email atau jenis akses"
                  accessibilityState={{ disabled: busy }}
                  disabled={busy}
                  onPress={onBackToEmail}
                  style={styles.link}
                >
                  <Text style={[styles.linkText, busy && styles.linkDisabled]}>
                    Ubah
                  </Text>
                </Pressable>
              </View>
              <Text style={styles.recipientEmail}>{email}</Text>
              <Text style={styles.recipientLabel}>{authRoles[role].label}</Text>
            </View>
          </View>

          <View>
            <Text style={styles.label}>Kode verifikasi</Text>
            <AuthCodeInput
              value={otpCode}
              editable={!busy}
              invalid={feedback?.field === 'code'}
              onChangeText={onChangeOtp}
              onSubmit={onVerifyLogin}
            />
            {USE_DUMMY_API && (
              <Text style={styles.demoHint}>
                Gunakan kode demo <Text style={styles.demoCode}>123456</Text>.
              </Text>
            )}
          </View>
        </>
      ) : (
        <>
          <AuthRoleToggle
            role={role}
            disabled={busy}
            onSelectRole={onSelectRole}
          />
          <View>
            <Text style={styles.label}>Email terdaftar</Text>
            <View
              style={[
                styles.emailField,
                compact && styles.compactEmailField,
                emailFocused && styles.fieldFocused,
                feedback?.field === 'email' && styles.fieldInvalid,
              ]}
            >
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <AppIcon
                  name="email-outline"
                  size={20}
                  color={authColors.green}
                />
              </View>
              <TextInput
                accessibilityLabel="Email terdaftar"
                placeholder="nama@email.com"
                placeholderTextColor={authColors.muted}
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                editable={!busy}
                keyboardType="email-address"
                returnKeyType="go"
                selectionColor={authColors.green}
                submitBehavior="submit"
                underlineColorAndroid="transparent"
                value={email}
                onBlur={() => setEmailFocused(false)}
                onChangeText={onChangeEmail}
                onFocus={() => setEmailFocused(true)}
                onSubmitEditing={onRequestOtp}
                style={styles.emailInput}
              />
            </View>
          </View>
        </>
      )}

      {feedback && (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={styles.error}
        >
          {feedback.message}
        </Text>
      )}

      <View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={primaryLabel}
          accessibilityState={{
            busy: primaryLoading,
            disabled: primaryDisabled,
          }}
          disabled={primaryDisabled}
          onPress={otpSent ? onVerifyLogin : onRequestOtp}
          style={({ pressed }) => [
            styles.primary,
            pressed && styles.primaryPressed,
            primaryDisabled && !primaryLoading && styles.primaryDisabled,
          ]}
        >
          {primaryLoading && <ActivityIndicator color={authColors.surface} />}
          <Text
            style={[
              styles.primaryLabel,
              primaryDisabled && !primaryLoading && styles.primaryLabelDisabled,
            ]}
          >
            {primaryLabel}
          </Text>
          {!primaryDisabled && (
            <AppIcon name="arrow-right" size={19} color={authColors.surface} />
          )}
        </Pressable>

        {otpSent && (
          <View style={styles.resendRow}>
            <Text style={styles.recipientLabel}>Belum menerima kode?</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                disabled: busy,
                busy: pendingAction === 'resend',
              }}
              disabled={busy}
              onPress={onRequestOtp}
              style={styles.link}
            >
              <Text style={[styles.linkText, busy && styles.linkDisabled]}>
                {pendingAction === 'resend' ? 'Mengirim ulang…' : 'Kirim ulang'}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    padding: 20,
    gap: 18,
    borderWidth: 1,
    borderColor: '#E3E7DF',
    borderRadius: 22,
    backgroundColor: authColors.surface,
  },
  compactCard: { padding: 16 },
  header: { gap: 5 },
  title: {
    color: authColors.ink,
    fontSize: 27,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  description: { color: authColors.muted, fontSize: 14, lineHeight: 20 },
  label: {
    color: authColors.ink,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  emailField: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: 13,
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    borderColor: authColors.border,
    backgroundColor: authColors.field,
  },
  compactEmailField: { paddingHorizontal: 10, gap: 8 },
  fieldFocused: {
    borderColor: authColors.green,
    backgroundColor: authColors.surface,
  },
  fieldInvalid: { borderColor: authColors.error },
  emailInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    color: authColors.ink,
    paddingVertical: 11,
  },
  error: {
    color: authColors.error,
    fontSize: 13,
    lineHeight: 19,
    marginTop: -9,
  },
  recipient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 10,
    paddingLeft: 11,
    paddingRight: 4,
    backgroundColor: authColors.greenSoft,
    borderRadius: 14,
  },
  recipientIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: authColors.greenTint,
  },
  recipientDetails: { flex: 1, minWidth: 0, gap: 2 },
  recipientTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  recipientTitle: { flexShrink: 1 },
  recipientLabel: { color: authColors.muted, fontSize: 13 },
  recipientEmail: { color: authColors.ink, fontSize: 14, fontWeight: '700' },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 9 },
  linkText: { color: authColors.green, fontSize: 14, fontWeight: '700' },
  linkDisabled: { color: authColors.muted },
  demoHint: { color: authColors.muted, fontSize: 13, marginTop: 9 },
  demoCode: { color: authColors.ink, fontWeight: '700' },
  primary: {
    minHeight: 54,
    paddingHorizontal: 13,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: authColors.green,
    borderRadius: 13,
  },
  primaryPressed: { backgroundColor: authColors.greenDark },
  primaryDisabled: { backgroundColor: authColors.disabled },
  primaryLabel: {
    flexShrink: 1,
    textAlign: 'center',
    color: authColors.surface,
    fontSize: 15,
    fontWeight: '700',
  },
  primaryLabelDisabled: { color: authColors.muted },
  resendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
});
