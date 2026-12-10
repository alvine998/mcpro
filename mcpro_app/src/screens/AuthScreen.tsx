import React, { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthBrandHero } from '../components/auth/AuthBrandHero';
import { OTP_LENGTH } from '../components/auth/AuthCodeInput';
import {
  AuthFeedback,
  AuthOtpCard,
  AuthPendingAction,
} from '../components/auth/AuthOtpCard';
import { authColors } from '../components/auth/authTheme';
import { useAppContext } from '../context/AppContext';
import { MOCK_USERS } from '../data/mockData';
import { USE_DUMMY_API } from '../services/apiClient';
import { UserRole } from '../types/models';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AuthScreen: React.FC = () => {
  const { requestOtp, loginWithOtp } = useAppContext();
  const insets = useSafeAreaInsets();
  const [role, setRole] = useState<UserRole>('buyer');
  const [email, setEmail] = useState(
    USE_DUMMY_API ? MOCK_USERS.buyer.email : '',
  );
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [pendingAction, setPendingAction] = useState<AuthPendingAction | null>(
    null,
  );
  const [feedback, setFeedback] = useState<AuthFeedback | null>(null);
  const operationInProgress = useRef(false);

  const backToEmail = () => {
    if (operationInProgress.current) {
      return;
    }
    Keyboard.dismiss();
    setOtpCode('');
    setOtpSent(false);
    setFeedback(null);
  };

  useEffect(() => {
    if (!otpSent) {
      return;
    }
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        backToEmail();
        return true;
      },
    );
    return () => subscription.remove();
  }, [otpSent]);

  const handleSelectRole = (nextRole: UserRole) => {
    if (operationInProgress.current || nextRole === role) {
      return;
    }
    setRole(nextRole);
    if (USE_DUMMY_API && email === MOCK_USERS[role].email) {
      setEmail(MOCK_USERS[nextRole].email);
      setFeedback(null);
    }
  };

  const handleChangeEmail = (value: string) => {
    setEmail(value);
    setFeedback(null);
  };

  const handleChangeOtp = (value: string) => {
    setOtpCode(value.replace(/\D/g, '').slice(0, OTP_LENGTH));
    setFeedback(null);
  };

  const handleRequestOtp = async () => {
    const normalizedEmail = email.trim();
    if (operationInProgress.current || !normalizedEmail) {
      return;
    }
    if (!emailPattern.test(normalizedEmail)) {
      setFeedback({
        field: 'email',
        message: 'Periksa kembali format alamat email Anda.',
      });
      return;
    }

    operationInProgress.current = true;
    setPendingAction(otpSent ? 'resend' : 'send');
    setFeedback(null);
    Keyboard.dismiss();
    try {
      const sent = await requestOtp(normalizedEmail).catch(() => false);
      if (sent) {
        setEmail(normalizedEmail);
        setOtpCode('');
        setOtpSent(true);
      } else {
        setFeedback({
          message: 'Kode belum terkirim. Periksa alamat email atau coba lagi.',
        });
      }
    } finally {
      operationInProgress.current = false;
      setPendingAction(null);
    }
  };

  const handleVerifyLogin = async () => {
    if (operationInProgress.current || otpCode.length !== OTP_LENGTH) {
      return;
    }

    operationInProgress.current = true;
    setPendingAction('verify');
    setFeedback(null);
    Keyboard.dismiss();
    try {
      const verified = await loginWithOtp(email, otpCode, role).catch(
        () => false,
      );
      if (!verified) {
        setFeedback({
          field: 'code',
          message:
            'Verifikasi belum berhasil. Periksa kode atau coba kirim ulang.',
        });
      }
    } finally {
      operationInProgress.current = false;
      setPendingAction(null);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { paddingTop: insets.top }]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: insets.bottom + 24,
            paddingLeft: insets.left + 20,
            paddingRight: insets.right + 20,
          },
        ]}
        contentInsetAdjustmentBehavior="never"
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.contentColumn}>
          <AuthBrandHero />
          <AuthOtpCard
            role={role}
            email={email}
            otpCode={otpCode}
            otpSent={otpSent}
            pendingAction={pendingAction}
            feedback={feedback}
            onSelectRole={handleSelectRole}
            onChangeEmail={handleChangeEmail}
            onChangeOtp={handleChangeOtp}
            onRequestOtp={handleRequestOtp}
            onVerifyLogin={handleVerifyLogin}
            onBackToEmail={backToEmail}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: authColors.canvas },
  scrollContent: { flexGrow: 1, paddingTop: 16 },
  contentColumn: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    gap: 18,
  },
});
