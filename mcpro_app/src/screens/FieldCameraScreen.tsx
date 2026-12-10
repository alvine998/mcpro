import React from 'react';
import { EmptyState } from '../components/common/EmptyState';
import { RefreshableScrollView } from '../components/common/RefreshableScrollView';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { GeotagCameraPreview } from '../components/fieldCamera/GeotagCameraPreview';
import { useAppContext } from '../context/AppContext';

export function FieldCameraScreen() {
  const { units, isLoading, isOfflineMode, uploadGeotagPhoto } =
    useAppContext();

  return (
    <>
      <ScreenHeader
        title="Dokumentasi lokasi"
        subtitle="Uji alur unggah dengan foto contoh dan koordinat unit"
      />
      <RefreshableScrollView>
        {units.length > 0 ? (
          <GeotagCameraPreview
            units={units}
            isOfflineMode={isOfflineMode}
            onUpload={uploadGeotagPhoto}
          />
        ) : (
          <EmptyState
            icon="camera-outline"
            title="Belum ada unit tugas"
            description="Dokumentasi tersedia setelah unit ditugaskan."
            loading={isLoading}
          />
        )}
      </RefreshableScrollView>
    </>
  );
}
