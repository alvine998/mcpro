import React from 'react';
import { StyleSheet } from 'react-native';
import { EmptyState } from '../components/common/EmptyState';
import { RefreshableScrollView } from '../components/common/RefreshableScrollView';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { MilestoneTimelineList } from '../components/unitDetail/MilestoneTimelineList';
import { UnitMapAndHandoverCard } from '../components/unitDetail/UnitMapAndHandoverCard';
import { UnitOverviewCard } from '../components/unitDetail/UnitOverviewCard';
import { useAppContext } from '../context/AppContext';
import { spacing } from '../theme/tokens';

interface UnitDetailScreenProps {
  unitId: string;
  onBack: () => void;
}

export function UnitDetailScreen({ unitId, onBack }: UnitDetailScreenProps) {
  const { units, isLoading, signHandover } = useAppContext();
  const unit = units.find(item => item.id === unitId);

  return (
    <>
      <ScreenHeader
        title="Detail progres"
        subtitle={unit ? `Unit ${unit.code}` : undefined}
        onBack={onBack}
      />
      <RefreshableScrollView contentContainerStyle={styles.content}>
        {unit ? (
          <>
            <UnitOverviewCard unit={unit} variant="buyer" />
            {unit.milestones.length ? (
              <MilestoneTimelineList
                key={unit.id}
                milestones={unit.milestones}
              />
            ) : (
              <EmptyState
                icon="timeline-outline"
                title="Belum ada tahapan"
                description="Linimasa akan tampil saat tahap konstruksi tersedia."
              />
            )}
            <UnitMapAndHandoverCard unit={unit} onSignHandover={signHandover} />
          </>
        ) : (
          <EmptyState
            icon="home-search-outline"
            title="Unit tidak ditemukan"
            description="Kembali ke beranda untuk memilih unit lain."
            loading={isLoading}
          />
        )}
      </RefreshableScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.xl },
});
