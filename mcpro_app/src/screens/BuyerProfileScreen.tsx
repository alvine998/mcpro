import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '../components/common/AppButton';
import { RefreshableScrollView } from '../components/common/RefreshableScrollView';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { ProfileSettingsForm } from '../components/profile/ProfileSettingsForm';
import { ProfileSummaryCard } from '../components/profile/ProfileSummaryCard';
import { useAppContext } from '../context/AppContext';
import { spacing } from '../theme/tokens';

interface BuyerProfileScreenProps {
  onLogout: () => void;
}

export function BuyerProfileScreen({ onLogout }: BuyerProfileScreenProps) {
  const { user, updateProfile } = useAppContext();
  if (!user) return null;

  return (
    <>
      <ScreenHeader
        title="Profil"
        subtitle="Data akun dan preferensi notifikasi"
      />
      <RefreshableScrollView>
        <ProfileSummaryCard user={user} />
        <ProfileSettingsForm user={user} onSave={updateProfile} />
        <View style={styles.actions}>
          <AppButton
            label="Keluar dari akun"
            icon="logout"
            variant="danger"
            onPress={onLogout}
          />
        </View>
      </RefreshableScrollView>
    </>
  );
}

const styles = StyleSheet.create({ actions: { gap: spacing.xs } });
