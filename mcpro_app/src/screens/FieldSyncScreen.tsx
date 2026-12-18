import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { AppButton } from '../components/common/AppButton';
import { EmptyState } from '../components/common/EmptyState';
import { RefreshableScrollView } from '../components/common/RefreshableScrollView';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { SectionHeading } from '../components/common/SectionHeading';
import { StatusBadge } from '../components/common/StatusBadge';
import { SurfaceCard } from '../components/common/SurfaceCard';
import { OfflineQueueCard } from '../components/fieldSync/OfflineQueueCard';
import { useAppContext } from '../context/AppContext';
import { USE_DUMMY_API } from '../services/apiClient';
import { colors, spacing, typography } from '../theme/tokens';

export function FieldSyncScreen() {
  const {
    offlineQueue,
    pendingSyncCount,
    isLoading,
    isOfflineMode,
    isSyncing,
    toggleOfflineMode,
    syncOfflineQueue,
    discardOfflineItem,
  } = useAppContext();
  const pending = offlineQueue.filter(item => item.status !== 'synced');
  const synced = offlineQueue.filter(item => item.status === 'synced');

  return (
    <>
      <ScreenHeader
        title="Sinkronisasi"
        subtitle="Kelola perubahan yang disimpan saat offline"
      />
      <RefreshableScrollView>
        <SurfaceCard style={styles.summary}>
          <View style={styles.status}>
            <Text style={styles.count}>{pendingSyncCount} menunggu</Text>
            <StatusBadge
              label={isOfflineMode ? 'Offline' : 'Online'}
              tone={isOfflineMode ? 'warning' : 'success'}
            />
          </View>
          <View style={styles.setting}>
            <View style={styles.copy}>
              <Text style={styles.settingTitle}>Mode offline</Text>
              <Text style={styles.hint}>
                {isOfflineMode
                  ? 'Matikan mode offline untuk mengirim perubahan otomatis.'
                  : 'Perubahan dikirim otomatis saat koneksi tersedia.'}
              </Text>
            </View>
            <Switch
              accessibilityLabel="Mode offline"
              value={isOfflineMode}
              onValueChange={toggleOfflineMode}
              trackColor={{ true: colors.brandTeal }}
            />
          </View>
          <AppButton
            label="Sinkronkan sekarang"
            icon="cloud-sync-outline"
            loading={isSyncing}
            disabled={isOfflineMode || !pendingSyncCount}
            onPress={syncOfflineQueue}
          />
        </SurfaceCard>
        <SectionHeading title="Antrean" detail={`${pending.length} item`} />
        {pending.map(item => (
          <OfflineQueueCard
            key={item.id}
            item={item}
            onDiscard={
              USE_DUMMY_API || isSyncing
                ? undefined
                : () => discardOfflineItem(item.id)
            }
          />
        ))}
        {!pending.length && (
          <EmptyState
            icon="cloud-check-outline"
            title="Antrean kosong"
            description="Perubahan baru yang dibuat saat offline akan muncul di sini."
            loading={isLoading}
          />
        )}
        {synced.length > 0 && (
          <>
            <SectionHeading
              title="Sudah tersinkron"
              detail={`${synced.length} item`}
            />
            {synced.map(item => (
              <OfflineQueueCard key={item.id} item={item} />
            ))}
          </>
        )}
      </RefreshableScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  summary: { gap: spacing.md, marginBottom: spacing.lg },
  status: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  count: { ...typography.h2, color: colors.textPrimary },
  setting: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  copy: { flex: 1, gap: spacing.xxs },
  settingTitle: { ...typography.h3, color: colors.textPrimary },
  hint: { ...typography.caption, color: colors.textMuted },
});
