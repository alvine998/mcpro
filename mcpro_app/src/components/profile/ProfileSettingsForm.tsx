import React, { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { USE_DUMMY_API } from '../../services/apiClient';
import { colors, spacing, typography } from '../../theme/tokens';
import { UserProfile } from '../../types/models';
import { moderateScale } from '../../utils/responsive';
import { AppButton } from '../common/AppButton';
import { SurfaceCard } from '../common/SurfaceCard';
import { FormInput } from '../common/FormInput';

interface ProfileSettingsFormProps {
  user: UserProfile;
  onSave: (updated: UserProfile) => Promise<void>;
}

export const ProfileSettingsForm: React.FC<ProfileSettingsFormProps> = ({
  user,
  onSave,
}) => {
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [biometric, setBiometric] = useState(user.biometricEnabled);
  const [waNotif, setWaNotif] = useState(user.whatsappNotifEnabled);
  const [pushNotif, setPushNotif] = useState(user.pushNotifEnabled);
  const [saving, setSaving] = useState(false);

  const changed =
    name.trim() !== user.name ||
    phone.trim() !== user.phone ||
    biometric !== user.biometricEnabled ||
    waNotif !== user.whatsappNotifEnabled ||
    pushNotif !== user.pushNotifEnabled;

  const handleSave = async () => {
    setSaving(true);
    await onSave({
      ...user,
      name: name.trim(),
      phone: phone.trim(),
      biometricEnabled: biometric,
      whatsappNotifEnabled: waNotif,
      pushNotifEnabled: pushNotif,
    }).finally(() => setSaving(false));
  };

  return (
    <SurfaceCard style={styles.card}>
      <Text style={styles.title}>Pengaturan akun</Text>

      <FormInput
        label="Nama lengkap"
        placeholder="Nama lengkap Anda"
        value={name}
        onChangeText={setName}
        editable={USE_DUMMY_API}
        icon="account-outline"
      />
      <FormInput
        label="Nomor HP / WhatsApp"
        placeholder="08xxxxxxxxxx"
        value={phone}
        onChangeText={setPhone}
        icon="phone-outline"
        keyboardType="phone-pad"
      />

      <View style={styles.toggleRow}>
        <View style={styles.toggleText}>
          <Text style={styles.toggleTitle}>Preferensi biometrik atau PIN</Text>
          <Text style={styles.toggleSub}>Simpan preferensi keamanan akun</Text>
        </View>
        <Switch
          accessibilityLabel="Preferensi biometrik atau PIN"
          value={biometric}
          onValueChange={setBiometric}
          trackColor={{ true: colors.brandTeal }}
        />
      </View>

      <View style={styles.toggleRow}>
        <View style={styles.toggleText}>
          <Text style={styles.toggleTitle}>Notifikasi WhatsApp</Text>
          <Text style={styles.toggleSub}>
            Saya menyetujui penggunaan nomor ini untuk menerima progres dan
            pengumuman melalui WhatsApp.
          </Text>
        </View>
        <Switch
          accessibilityLabel="Notifikasi WhatsApp"
          value={waNotif}
          onValueChange={setWaNotif}
          trackColor={{ true: colors.brandTeal }}
        />
      </View>

      <View style={styles.toggleRow}>
        <View style={styles.toggleText}>
          <Text style={styles.toggleTitle}>Notifikasi aplikasi</Text>
          <Text style={styles.toggleSub}>
            Pembaruan progres dan pengumuman di aplikasi
          </Text>
        </View>
        <Switch
          accessibilityLabel="Notifikasi aplikasi"
          value={pushNotif}
          onValueChange={setPushNotif}
          trackColor={{ true: colors.brandTeal }}
        />
      </View>

      <AppButton
        label="Simpan perubahan"
        icon="content-save-outline"
        onPress={handleSave}
        loading={saving}
        disabled={!changed || !name.trim() || (waNotif && !phone.trim())}
        style={styles.saveBtn}
      />
    </SurfaceCard>
  );
};

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.md,
  },
  title: {
    ...typography.h3,
    fontSize: moderateScale(15),
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    gap: spacing.sm,
  },
  toggleText: {
    flex: 1,
  },
  toggleTitle: {
    fontSize: moderateScale(13.5),
    fontWeight: '600',
    color: colors.textPrimary,
  },
  toggleSub: {
    fontSize: moderateScale(11.5),
    color: colors.textMuted,
    marginTop: 2,
  },
  saveBtn: {
    marginTop: spacing.md,
  },
});
