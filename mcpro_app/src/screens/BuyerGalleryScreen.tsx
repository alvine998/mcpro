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
import { openApiFile } from '../services/fileAccess';
import { hotToast } from '../components/common/HotToast';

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
  const previews = filtered.filter(item => item.mediaType === 'photo');
  const activeIndex = previews.findIndex(item => item.id === openId);
  const preview = previews[activeIndex];
  const openMedia = (id: string) => {
    const item = filtered.find(file => file.id === id);
    if (item?.mediaType === 'video') {
      openApiFile(item.imageUrl).catch(() =>
        hotToast.error('Video gagal dibuka', 'Coba lagi dalam beberapa saat.'),
      );
    } else {
      setOpenId(id);
    }
  };

  return (
    <>
      <ScreenHeader
        title="Dokumentasi Proyek"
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
          detail={`${filtered.length} file`}
        />
        {filtered.map(item => (
          <GalleryPhotoCard key={item.id} item={item} onOpen={openMedia} />
        ))}
        {!filtered.length && (
          <EmptyState
            icon="image-multiple-outline"
            title="Belum ada dokumentasi"
            description="Dokumentasi progres unit akan tampil di sini."
            loading={isLoading}
          />
        )}
      </RefreshableScrollView>
      {preview && (
        <GalleryViewer
          item={preview}
          position={activeIndex + 1}
          count={previews.length}
          onClose={() => setOpenId(null)}
          onPrevious={
            activeIndex > 0
              ? () => setOpenId(previews[activeIndex - 1].id)
              : undefined
          }
          onNext={
            activeIndex + 1 < previews.length
              ? () => setOpenId(previews[activeIndex + 1].id)
              : undefined
          }
        />
      )}
    </>
  );
}
