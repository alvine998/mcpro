import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import { AppButton } from '../components/common/AppButton';
import { ChoiceGroup } from '../components/common/ChoiceGroup';
import { EmptyState } from '../components/common/EmptyState';
import { RefreshableScrollView } from '../components/common/RefreshableScrollView';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { SectionHeading } from '../components/common/SectionHeading';
import { CreateDefectModal } from '../components/fieldDefects/CreateDefectModal';
import { DefectCard } from '../components/fieldDefects/DefectCard';
import { useAppContext } from '../context/AppContext';
import { spacing } from '../theme/tokens';

const filters = [
  { value: 'all', label: 'Semua' },
  { value: 'active', label: 'Perlu tindakan' },
  { value: 'verified', label: 'Terverifikasi' },
] as const;

export function FieldDefectsScreen() {
  const {
    defects,
    units,
    offlineQueue,
    isLoading,
    submitDefect,
    cycleDefectStatus,
  } = useAppContext();
  const pendingStatusIds = new Set(
    offlineQueue
      .filter(
        item => item.actionType === 'defect_status' && item.status !== 'synced',
      )
      .map(item => item.defectId),
  );
  const [filter, setFilter] =
    useState<(typeof filters)[number]['value']>('all');
  const [modalVisible, setModalVisible] = useState(false);
  const visibleDefects = defects.filter(
    defect =>
      filter === 'all' ||
      (filter === 'verified'
        ? defect.status === 'verified'
        : defect.status !== 'verified'),
  );

  return (
    <>
      <ScreenHeader
        title="Temuan lapangan"
        subtitle="Catat temuan dan pantau perbaikannya"
      />
      <RefreshableScrollView>
        <AppButton
          label="Catat temuan"
          icon="plus"
          onPress={() => setModalVisible(true)}
          disabled={!units.length}
          style={styles.action}
        />
        <ChoiceGroup
          options={filters}
          value={filter}
          onChange={setFilter}
          segmented
        />
        <SectionHeading
          title="Daftar temuan"
          detail={`${visibleDefects.length} temuan`}
        />
        {visibleDefects.map(defect => (
          <DefectCard
            key={defect.id}
            defect={defect}
            statusPending={pendingStatusIds.has(defect.id)}
            onCycleStatus={cycleDefectStatus}
          />
        ))}
        {!visibleDefects.length && (
          <EmptyState
            icon="alert-circle-outline"
            title={
              filter === 'all'
                ? 'Belum ada temuan'
                : 'Tidak ada temuan dalam status ini'
            }
            description={
              units.length
                ? 'Temuan inspeksi unit akan tampil di sini.'
                : 'Pencatatan tersedia setelah unit ditugaskan.'
            }
            loading={isLoading}
          />
        )}
      </RefreshableScrollView>
      <CreateDefectModal
        visible={modalVisible}
        units={units}
        onClose={() => setModalVisible(false)}
        onSubmit={async payload => {
          const saved = await submitDefect(payload);
          if (saved) setFilter('all');
          return saved;
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({ action: { marginBottom: spacing.md } });
