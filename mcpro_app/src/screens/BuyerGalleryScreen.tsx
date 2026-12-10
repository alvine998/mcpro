import React, { useState } from 'react';
import { ChoiceGroup } from '../components/common/ChoiceGroup';
import { EmptyState } from '../components/common/EmptyState';
import { RefreshableScrollView } from '../components/common/RefreshableScrollView';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { SectionHeading } from '../components/common/SectionHeading';
import { UnitFilter } from '../components/common/UnitFilter';
import { GalleryPhotoCard } from '../components/gallery/GalleryPhotoCard';
import { GalleryViewer } from '../components/gallery/GalleryViewer';
import { useAppContext } from '../context/AppContext';

export function BuyerGalleryScreen() {
  const { media, units, isLoading } = useAppContext();
  const [unitId, setUnitId] = useState('');
  const [stage, setStage] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const activeUnitId =
    units.length > 1 && units.some(unit => unit.id === unitId) ? unitId : '';
  const unitPhotos = media.filter(
    item => !activeUnitId || item.unitId === activeUnitId,
  );
  const stages = [...new Set(unitPhotos.map(item => item.milestoneName))];
  const activeStage = stages.includes(stage) ? stage : '';
  const filtered = unitPhotos.filter(
    item => !activeStage || item.milestoneName === activeStage,
  );
  const activeIndex = filtered.findIndex(item => item.id === openId);
  const preview = filtered[activeIndex];

  return (
    <>
      <ScreenHeader
        title="Galeri progres"
        subtitle="Dokumentasi pembangunan unit Anda"
      />
      <RefreshableScrollView>
        <UnitFilter
          units={units}
          value={activeUnitId}
          onChange={id => {
            setUnitId(id);
            setStage('');
          }}
        />
        {stages.length > 1 && (
          <ChoiceGroup
            horizontal
            label="Tahap konstruksi"
            options={[
              { value: '', label: 'Semua tahap' },
              ...stages.map(value => ({ value, label: value })),
            ]}
            value={activeStage}
            onChange={setStage}
          />
        )}
        <SectionHeading
          title="Dokumentasi"
          detail={`${filtered.length} foto`}
        />
        {filtered.map(item => (
          <GalleryPhotoCard key={item.id} item={item} onOpen={setOpenId} />
        ))}
        {!filtered.length && (
          <EmptyState
            icon="image-multiple-outline"
            title="Belum ada foto"
            description="Dokumentasi progres unit akan tampil di sini."
            loading={isLoading}
          />
        )}
      </RefreshableScrollView>
      {preview && (
        <GalleryViewer
          item={preview}
          position={activeIndex + 1}
          count={filtered.length}
          onClose={() => setOpenId(null)}
          onPrevious={
            activeIndex > 0
              ? () => setOpenId(filtered[activeIndex - 1].id)
              : undefined
          }
          onNext={
            activeIndex + 1 < filtered.length
              ? () => setOpenId(filtered[activeIndex + 1].id)
              : undefined
          }
        />
      )}
    </>
  );
}
