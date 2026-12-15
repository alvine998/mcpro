import React, { useDeferredValue, useState } from 'react';
import { ChoiceGroup } from '../components/common/ChoiceGroup';
import { EmptyState } from '../components/common/EmptyState';
import { FormInput } from '../components/common/FormInput';
import { IconButton } from '../components/common/IconButton';
import { RefreshableScrollView } from '../components/common/RefreshableScrollView';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { SectionHeading } from '../components/common/SectionHeading';
import { BulkUpdateModal } from '../components/fieldUnits/BulkUpdateModal';
import { FieldStatusBanner } from '../components/fieldUnits/FieldStatusBanner';
import { FieldUnitCard } from '../components/fieldUnits/FieldUnitCard';
import { useAppContext } from '../context/AppContext';
import { USE_DUMMY_API } from '../services/apiClient';
import { AppButton } from '../components/common/AppButton';

interface FieldUnitsScreenProps {
  onOpenUnitUpdate: (unitId: string) => void;
  onOpenSync: () => void;
  onLogout: () => void;
}

export function FieldUnitsScreen({
  onOpenUnitUpdate,
  onOpenSync,
  onLogout,
}: FieldUnitsScreenProps) {
  const {
    user,
    units,
    isLoading,
    isOfflineMode,
    pendingSyncCount,
    bulkUpdateBlock,
    switchRoleDemo,
  } = useAppContext();
  const [query, setQuery] = useState('');
  const [block, setBlock] = useState('');
  const [bulkVisible, setBulkVisible] = useState(false);
  const search = useDeferredValue(query.trim().toLowerCase());
  const blocks = [...new Set(units.map(unit => unit.blockName))];
  const activeBlock = blocks.includes(block) ? block : '';
  const hasFilters = Boolean(search || activeBlock);
  const visibleUnits = units.filter(
    unit =>
      (!activeBlock || unit.blockName === activeBlock) &&
      [unit.code, unit.projectName, unit.buyerName, unit.clusterName].some(
        value => value.toLowerCase().includes(search),
      ),
  );

  const resetFilters = () => {
    setQuery('');
    setBlock('');
  };

  return (
    <>
      <ScreenHeader
        title="Unit lapangan"
        action={
          <IconButton
            icon="logout"
            label="Keluar dari akun"
            onPress={onLogout}
          />
        }
      />
      <RefreshableScrollView>
        <FieldStatusBanner
          supervisorName={user?.name ?? 'Pengawas lapangan'}
          isOfflineMode={isOfflineMode}
          pendingSyncCount={pendingSyncCount}
          assignedCount={units.length}
          onOpenSync={onOpenSync}
          onOpenBulkModal={() => setBulkVisible(true)}
        />
        <FormInput
          label="Cari unit, proyek, atau pembeli"
          placeholder="Cari kode unit, proyek, atau nama pembeli"
          value={query}
          onChangeText={setQuery}
          icon="magnify"
          autoCapitalize="none"
        />
        {blocks.length > 1 && (
          <ChoiceGroup
            horizontal
            options={[
              { value: '', label: 'Semua blok' },
              ...blocks.map(value => ({ value, label: value })),
            ]}
            value={activeBlock}
            onChange={setBlock}
          />
        )}
        <SectionHeading
          title="Unit tugas"
          detail={`${visibleUnits.length} unit`}
        />
        {visibleUnits.map(unit => (
          <FieldUnitCard key={unit.id} unit={unit} onPress={onOpenUnitUpdate} />
        ))}
        {!visibleUnits.length && (
          <EmptyState
            icon={hasFilters ? 'magnify' : 'clipboard-list-outline'}
            title={hasFilters ? 'Unit tidak ditemukan' : 'Belum ada unit tugas'}
            description={
              hasFilters
                ? 'Coba kata kunci lain atau ubah pilihan blok.'
                : 'Unit akan tampil setelah proyek menugaskan unit kepada Anda.'
            }
            loading={isLoading}
            action={
              hasFilters
                ? { label: 'Hapus filter', onPress: resetFilters }
                : undefined
            }
          />
        )}
        {USE_DUMMY_API && (
          <AppButton
            label="Beralih ke demo pembeli"
            icon="account-switch-outline"
            variant="secondary"
            compact
            onPress={() => switchRoleDemo('buyer')}
          />
        )}
      </RefreshableScrollView>
      <BulkUpdateModal
        visible={bulkVisible}
        units={units}
        onClose={() => setBulkVisible(false)}
        onSubmit={bulkUpdateBlock}
      />
    </>
  );
}
