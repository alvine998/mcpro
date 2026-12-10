import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import { AppButton } from '../components/common/AppButton';
import { ChoiceGroup } from '../components/common/ChoiceGroup';
import { EmptyState } from '../components/common/EmptyState';
import { RefreshableScrollView } from '../components/common/RefreshableScrollView';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { NotificationCard } from '../components/notifications/NotificationCard';
import { useAppContext } from '../context/AppContext';
import { spacing } from '../theme/tokens';

const filters = [
  { value: 'all', label: 'Semua' },
  { value: 'unread', label: 'Belum dibaca' },
] as const;

interface NotificationsScreenProps {
  onBack: () => void;
}

export function NotificationsScreen({ onBack }: NotificationsScreenProps) {
  const {
    notifications,
    isLoading,
    unreadNotificationsCount,
    markAllNotificationsRead,
  } = useAppContext();
  const [filter, setFilter] =
    useState<(typeof filters)[number]['value']>('all');
  const [marking, setMarking] = useState(false);
  const items = notifications
    .filter(item => filter === 'all' || !item.read)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const markRead = async () => {
    setMarking(true);
    try {
      await markAllNotificationsRead();
    } finally {
      setMarking(false);
    }
  };

  return (
    <>
      <ScreenHeader
        title="Notifikasi"
        subtitle={`${unreadNotificationsCount} belum dibaca`}
        onBack={onBack}
      />
      <RefreshableScrollView>
        <ChoiceGroup
          options={filters}
          value={filter}
          onChange={setFilter}
          segmented
        />
        {unreadNotificationsCount > 0 && (
          <AppButton
            label="Tandai semua sudah dibaca"
            icon="check-all"
            variant="secondary"
            compact
            loading={marking}
            onPress={markRead}
            style={styles.action}
          />
        )}
        {items.map(item => (
          <NotificationCard key={item.id} item={item} />
        ))}
        {!items.length && (
          <EmptyState
            icon="bell-outline"
            title={
              filter === 'all' ? 'Belum ada notifikasi' : 'Semua sudah dibaca'
            }
            description={
              filter === 'all'
                ? 'Pembaruan progres dan pengumuman akan tampil di sini.'
                : 'Anda sudah membaca semua notifikasi saat ini.'
            }
            loading={isLoading}
          />
        )}
      </RefreshableScrollView>
    </>
  );
}

const styles = StyleSheet.create({ action: { marginBottom: spacing.md } });
