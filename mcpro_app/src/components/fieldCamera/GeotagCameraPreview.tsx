import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { USE_DUMMY_API } from '../../services/apiClient';
import { capturePhoto } from '../../services/capturePhoto';
import { hotToast } from '../common/HotToast';
import { colors, spacing } from '../../theme/tokens';
import { GeoCoordinate, PropertyUnit } from '../../types/models';
import {
  formatDateId,
  getCurrentTimeWib,
  getTodayIso,
} from '../../utils/formatters';
import { moderateScale, verticalScale } from '../../utils/responsive';
import { ChoiceGroup } from '../common/ChoiceGroup';
import { EmptyState } from '../common/EmptyState';
import { PhotoSurface } from '../common/PhotoSurface';
import { SectionHeading } from '../common/SectionHeading';
import { DatePickerField } from '../common/DatePickerField';
import { AppButton } from '../common/AppButton';
import { SurfaceCard } from '../common/SurfaceCard';
import { FormInput } from '../common/FormInput';
import { OsmMapView } from '../common/OsmMapView';

const SAMPLE_SITE_PHOTOS = [
  'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=900&q=80',
];

interface GeotagCameraPreviewProps {
  units: PropertyUnit[];
  isOfflineMode: boolean;
  onUpload: (params: {
    unitId: string;
    unitCode: string;
    milestoneId: string;
    milestoneName: string;
    caption: string;
    takenAt: string;
    coordinate: GeoCoordinate;
    imageUrl: string;
    fileType?: string;
    fileName?: string;
  }) => Promise<boolean>;
}

export const GeotagCameraPreview: React.FC<GeotagCameraPreviewProps> = ({
  units,
  isOfflineMode,
  onUpload,
}) => {
  const [unitId, setUnitId] = useState(units[0]?.id ?? '');
  const [photoIdx, setPhotoIdx] = useState(0);
  const [photo, setPhoto] =
    useState<Awaited<ReturnType<typeof capturePhoto>>>(null);
  const [capturing, setCapturing] = useState(false);
  const [stageId, setStageId] = useState('');
  const [takenAt, setTakenAt] = useState(getTodayIso());
  const [caption, setCaption] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedUnit = units.find(u => u.id === unitId) ?? units[0];
  if (!selectedUnit) return null;

  const activeStage =
    selectedUnit.milestones.find(m => m.id === stageId) ??
    selectedUnit.milestones.find(m => m.status === 'in_progress') ??
    selectedUnit.milestones[0];

  if (!activeStage) {
    return (
      <>
        <ChoiceGroup
          label="Unit"
          options={units.map(unit => ({ value: unit.id, label: unit.code }))}
          value={selectedUnit.id}
          onChange={value => {
            setUnitId(value);
            setPhoto(null);
          }}
        />
        <EmptyState
          icon="image-outline"
          title="Tahap belum tersedia"
          description="Pilih unit yang sudah memiliki tahap konstruksi."
        />
      </>
    );
  }

  const picture = USE_DUMMY_API
    ? {
        imageUrl: SAMPLE_SITE_PHOTOS[photoIdx],
        coordinate: selectedUnit.coordinate,
        takenAt,
      }
    : photo;
  const handleCapture = async () => {
    setCapturing(true);
    try {
      const captured = await capturePhoto();
      if (captured) setPhoto(captured);
    } catch (error) {
      hotToast.error(
        'Foto tidak tersedia',
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setCapturing(false);
    }
  };

  const handleUpload = async () => {
    if (!picture) return;
    setSaving(true);
    const ok = await onUpload({
      unitId: selectedUnit.id,
      unitCode: selectedUnit.code,
      milestoneId: activeStage.id,
      milestoneName: activeStage.name,
      caption:
        caption.trim() ||
        `Dokumentasi lapangan tahap ${activeStage.name} unit ${selectedUnit.code}.`,
      ...picture,
    }).finally(() => setSaving(false));
    if (ok) {
      setCaption('');
      setPhoto(null);
    }
  };

  return (
    <View>
      <ChoiceGroup
        label="Unit"
        options={units.map(unit => ({ value: unit.id, label: unit.code }))}
        value={selectedUnit.id}
        onChange={value => {
          setUnitId(value);
          setPhoto(null);
        }}
      />
      <ChoiceGroup
        label="Tahap konstruksi"
        options={selectedUnit.milestones.map(stage => ({
          value: stage.id,
          label: stage.name,
        }))}
        value={activeStage.id}
        onChange={setStageId}
      />
      <SectionHeading title="Pratinjau" />

      <SurfaceCard noPadding variant="elevated" style={styles.cameraCard}>
        <View style={styles.previewWrap}>
          <PhotoSurface uri={picture?.imageUrl ?? ''} label="Foto lokasi" />
          <View style={styles.watermarkOverlay}>
            <Text style={styles.wmTitle}>
              UNIT {selectedUnit.code} ({activeStage.name})
            </Text>
            {picture && (
              <Text style={styles.wmMeta}>
                {picture.coordinate.latitude?.toFixed(6)},{' '}
                {picture.coordinate.longitude?.toFixed(6)}
                {' · '}
                {formatDateId(picture.takenAt)}
                {USE_DUMMY_API ? ` · ${getCurrentTimeWib()}` : ''}
              </Text>
            )}
          </View>
        </View>
        <View style={styles.camActions}>
          <AppButton
            label={USE_DUMMY_API ? 'Ganti foto contoh' : 'Ambil foto'}
            icon="camera-outline"
            loading={capturing}
            variant="secondary"
            compact
            onPress={
              USE_DUMMY_API
                ? () =>
                    setPhotoIdx(
                      index => (index + 1) % SAMPLE_SITE_PHOTOS.length,
                    )
                : handleCapture
            }
          />
        </View>
      </SurfaceCard>

      <SurfaceCard style={styles.formCard}>
        {USE_DUMMY_API && (
          <DatePickerField
            label="Tanggal Dokumentasi"
            value={takenAt}
            onChange={setTakenAt}
          />
        )}

        <FormInput
          label="Keterangan Foto Lapangan"
          placeholder="Tulis keterangan foto lapangan"
          value={caption}
          onChangeText={setCaption}
          icon="image-text"
          multiline
          numberOfLines={2}
        />

        <AppButton
          label={
            isOfflineMode
              ? 'Simpan Foto ke Antrian Offline'
              : 'Unggah Foto Bergeotag'
          }
          icon="cloud-upload-outline"
          variant={isOfflineMode ? 'teal' : 'primary'}
          onPress={handleUpload}
          loading={saving}
          disabled={!picture || capturing}
        />
      </SurfaceCard>

      <SectionHeading title="Lokasi unit" />
      <View style={styles.mapWrap}>
        <OsmMapView
          coordinate={selectedUnit.coordinate}
          markerTitle={`Lokasi unit ${selectedUnit.code}`}
          height={160}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  cameraCard: {
    marginBottom: spacing.md,
  },
  previewWrap: {
    height: verticalScale(200),
    position: 'relative',
  },
  watermarkOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(13, 39, 29, 0.91)',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  wmTitle: {
    fontSize: moderateScale(11),
    fontWeight: '700',
    color: colors.goldOnDark,
  },
  wmMeta: {
    fontSize: moderateScale(10.5),
    color: colors.textInverse,
    marginTop: 2,
  },
  camActions: {
    padding: spacing.sm,
  },
  mapWrap: {
    marginBottom: spacing.md,
  },
  formCard: {
    marginBottom: spacing.lg,
  },
});
