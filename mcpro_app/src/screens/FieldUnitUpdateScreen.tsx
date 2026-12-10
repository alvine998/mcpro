import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { EmptyState } from '../components/common/EmptyState';
import { OsmMapView } from '../components/common/OsmMapView';
import { RefreshableScrollView } from '../components/common/RefreshableScrollView';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { SectionHeading } from '../components/common/SectionHeading';
import { MilestoneChecklistEditor } from '../components/fieldUpdate/MilestoneChecklistEditor';
import { MilestoneStagePicker } from '../components/fieldUpdate/MilestoneStagePicker';
import { UnitOverviewCard } from '../components/unitDetail/UnitOverviewCard';
import { useAppContext } from '../context/AppContext';
import { spacing } from '../theme/tokens';

interface FieldUnitUpdateScreenProps {
  unitId: string;
  onBack: () => void;
}

export function FieldUnitUpdateScreen({
  unitId,
  onBack,
}: FieldUnitUpdateScreenProps) {
  const {
    units,
    media,
    offlineQueue,
    isLoading,
    isOfflineMode,
    updateMilestoneProgress,
  } = useAppContext();
  const unit = units.find(item => item.id === unitId);
  const [stageId, setStageId] = useState('');
  const activeStage =
    unit?.milestones.find(stage => stage.id === stageId) ??
    unit?.milestones.find(stage => stage.status === 'in_progress') ??
    unit?.milestones[0];

  return (
    <>
      <ScreenHeader
        title="Perbarui progres"
        subtitle={unit ? `Unit ${unit.code}` : undefined}
        onBack={onBack}
      />
      <RefreshableScrollView contentContainerStyle={styles.content}>
        {unit ? (
          <>
            <UnitOverviewCard unit={unit} variant="field" />
            {activeStage ? (
              <View style={styles.editor}>
                <MilestoneStagePicker
                  milestones={unit.milestones}
                  selectedStage={activeStage}
                  onSelect={setStageId}
                />
                <MilestoneChecklistEditor
                  key={activeStage.id}
                  milestone={activeStage}
                  isOfflineMode={isOfflineMode}
                  timezone={unit.timezone}
                  attachments={[
                    ...media
                      .filter(
                        file =>
                          file.unitId === unit.id &&
                          file.milestoneId === activeStage.id &&
                          file.approvalStatus === 'pending_pm' &&
                          !file.progressUpdateId,
                      )
                      .map(file => ({
                        id: file.id,
                        label: file.caption || file.milestoneName,
                      })),
                    ...offlineQueue
                      .filter(
                        item =>
                          item.actionType === 'geotag_photo' &&
                          item.unitId === unit.id &&
                          item.milestoneId === activeStage.id &&
                          item.status !== 'synced',
                      )
                      .map(item => ({
                        id: `local:${item.id}`,
                        label: `${item.summary} (antrean)`,
                      })),
                  ]}
                  onSave={payload =>
                    updateMilestoneProgress({ unitId: unit.id, ...payload })
                  }
                />
              </View>
            ) : (
              <EmptyState
                icon="clipboard-text-outline"
                title="Belum ada tahapan"
                description="Tahap akan tampil saat proyek menyiapkannya."
                loading={isLoading}
              />
            )}
            <View>
              <SectionHeading title="Lokasi unit" />
              <OsmMapView
                coordinate={unit.coordinate}
                markerTitle={unit.code}
                height={180}
              />
            </View>
          </>
        ) : (
          <EmptyState
            icon="clipboard-text-outline"
            title="Unit tidak ditemukan"
            description="Kembali ke daftar unit untuk memilih unit lain."
            loading={isLoading}
          />
        )}
      </RefreshableScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.xl },
  editor: { gap: spacing.sm },
});
