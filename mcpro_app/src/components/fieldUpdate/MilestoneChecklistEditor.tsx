import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  colors,
  layout,
  radius,
  spacing,
  typography,
} from '../../theme/tokens';
import { MilestoneStage } from '../../types/models';
import { getTodayIso } from '../../utils/formatters';
import { AppIcon } from '../common/AppIcon';
import { DatePickerField } from '../common/DatePickerField';
import { AppButton } from '../common/AppButton';
import { SurfaceCard } from '../common/SurfaceCard';
import { FormError } from '../common/FormError';
import { FormInput } from '../common/FormInput';
import { ProgressBar } from '../common/ProgressBar';
import { StatusBadge } from '../common/StatusBadge';

const approvalStatus = {
  approved: { label: 'Terverifikasi', tone: 'success' },
  pending_pm: { label: 'Menunggu verifikasi', tone: 'warning' },
  revision: { label: 'Perlu revisi', tone: 'danger' },
} as const;

interface MilestoneChecklistEditorProps {
  milestone: MilestoneStage;
  isOfflineMode: boolean;
  timezone?: string;
  attachments: { id: string; label: string }[];
  onSave: (payload: {
    milestoneId: string;
    subItemIdsCompleted: string[];
    attachmentIds?: string[];
    progressPercent: number;
    notes: string;
    updateDate: string;
  }) => Promise<boolean>;
}

export const MilestoneChecklistEditor: React.FC<
  MilestoneChecklistEditorProps
> = ({ milestone, isOfflineMode, timezone, attachments, onSave }) => {
  const [completedIds, setCompletedIds] = useState<string[]>(
    milestone.subItems.filter(s => s.completed).map(s => s.id),
  );
  const [percent, setPercent] = useState(String(milestone.progressPercent));
  const [notes, setNotes] = useState(milestone.notes);
  const [updateDate, setUpdateDate] = useState(getTodayIso(timezone));
  const [selectedAttachments, setSelectedAttachments] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const hasUnsavedEdits = useRef(false);

  useEffect(() => {
    if (hasUnsavedEdits.current) return;
    setCompletedIds(milestone.subItems.filter(s => s.completed).map(s => s.id));
    setPercent(String(milestone.proposedProgress ?? milestone.progressPercent));
    setNotes(milestone.notes);
  }, [milestone]);

  const toggleSubItem = (subId: string) => {
    hasUnsavedEdits.current = true;
    const next = completedIds.includes(subId)
      ? completedIds.filter(id => id !== subId)
      : [...completedIds, subId];
    setCompletedIds(next);
    const autoPct = Math.round(
      (next.length / Math.max(1, milestone.subItems.length)) * 100,
    );
    setPercent(String(autoPct));
  };

  const handleSubmit = async () => {
    const value = Number(percent);
    if (
      !percent.trim() ||
      !Number.isInteger(value) ||
      value < 0 ||
      value > 100
    ) {
      setError('Masukkan persentase antara 0 dan 100.');
      return;
    }

    setError('');
    setSaving(true);
    try {
      const saved = await onSave({
        milestoneId: milestone.id,
        subItemIdsCompleted: completedIds,
        attachmentIds: attachments
          .filter(file => selectedAttachments.includes(file.id))
          .map(file => file.id),
        progressPercent: value,
        notes: notes.trim(),
        updateDate,
      }).catch(() => false);
      if (saved) {
        hasUnsavedEdits.current = false;
        setSelectedAttachments([]);
      } else setError('Progres belum tersimpan. Coba kembali.');
    } finally {
      setSaving(false);
    }
  };

  const previewPercent = Math.max(0, Math.min(100, Number(percent) || 0));

  return (
    <SurfaceCard noPadding>
      <View style={styles.summary}>
        <View style={styles.summaryTop}>
          <Text style={styles.title}>Progres tahap</Text>
          <StatusBadge {...approvalStatus[milestone.approvalStatus]} />
        </View>
        <View style={styles.progressRow}>
          <Text style={styles.progressValue}>{previewPercent}%</Text>
          <Text style={styles.caption}>Bobot {milestone.weightPercent}%</Text>
        </View>
        <ProgressBar
          value={previewPercent}
          label={`Progres ${milestone.name}`}
        />
        {milestone.pmComment ? (
          <View style={styles.review}>
            <AppIcon
              name="comment-text-outline"
              size={18}
              color={colors.brandTeal}
            />
            <Text style={styles.reviewText}>{milestone.pmComment}</Text>
          </View>
        ) : null}
      </View>

      {attachments.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.title}>Lampiran foto</Text>
          {attachments.map(file => {
            const checked = selectedAttachments.includes(file.id);
            return (
              <Pressable
                key={file.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                onPress={() =>
                  setSelectedAttachments(ids =>
                    checked
                      ? ids.filter(id => id !== file.id)
                      : [...ids, file.id],
                  )
                }
              >
                <Text style={styles.caption}>
                  {checked ? '☑' : '☐'} {file.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {milestone.subItems.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionTitle}>
            <Text accessibilityRole="header" style={styles.title}>
              Daftar pekerjaan
            </Text>
            <Text style={styles.caption}>
              {completedIds.length}/{milestone.subItems.length} selesai
            </Text>
          </View>
          <View style={styles.list}>
            {milestone.subItems.map(sub => {
              const checked = completedIds.includes(sub.id);
              return (
                <Pressable
                  key={sub.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  onPress={() => toggleSubItem(sub.id)}
                  style={({ pressed }) => [
                    styles.subRow,
                    checked && styles.subRowChecked,
                    pressed && styles.pressed,
                  ]}
                >
                  <AppIcon
                    name={
                      checked ? 'checkbox-marked' : 'checkbox-blank-outline'
                    }
                    size={23}
                    color={checked ? colors.success : colors.textMuted}
                  />
                  <Text
                    style={[styles.subText, checked && styles.subTextChecked]}
                  >
                    {sub.title}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      <View style={styles.section}>
        <Text
          accessibilityRole="header"
          style={[styles.title, styles.formTitle]}
        >
          Detail pembaruan
        </Text>
        <FormInput
          label="Progres tahap (%)"
          placeholder="0–100"
          value={percent}
          onChangeText={value => {
            hasUnsavedEdits.current = true;
            setPercent(value);
          }}
          icon="percent"
          keyboardType="number-pad"
          maxLength={3}
          helperText={
            milestone.subItems.length
              ? 'Terhitung dari daftar pekerjaan. Bisa disesuaikan dari 0 sampai 100.'
              : 'Masukkan angka dari 0 sampai 100.'
          }
        />
        <DatePickerField
          label="Tanggal pembaruan"
          value={updateDate}
          onChange={setUpdateDate}
        />
        <FormInput
          label="Catatan pengawas (opsional)"
          placeholder="Tulis catatan pengawas (opsional)"
          value={notes}
          onChangeText={value => {
            hasUnsavedEdits.current = true;
            setNotes(value);
          }}
          icon="clipboard-text-outline"
          multiline
          numberOfLines={3}
        />
        <FormError message={error} />
        {isOfflineMode && (
          <View style={styles.offline}>
            <AppIcon
              name="cloud-off-outline"
              size={18}
              color={colors.warning}
            />
            <Text style={styles.offlineText}>
              Mode offline aktif. Pembaruan masuk ke antrean sinkronisasi.
            </Text>
          </View>
        )}
        <AppButton
          label={
            isOfflineMode
              ? 'Simpan ke antrean offline'
              : 'Kirim untuk verifikasi'
          }
          icon={isOfflineMode ? 'cloud-off-outline' : 'check-decagram-outline'}
          onPress={handleSubmit}
          loading={saving}
        />
      </View>
    </SurfaceCard>
  );
};

const styles = StyleSheet.create({
  summary: {
    padding: spacing.md,
    gap: spacing.xs,
    backgroundColor: colors.field,
  },
  summaryTop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  progressRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  progressValue: {
    ...typography.hero,
    fontVariant: ['tabular-nums'],
    color: colors.brandTeal,
  },
  caption: {
    ...typography.caption,
    color: colors.textMuted,
  },
  review: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: radius.sm,
    backgroundColor: colors.brandTealSoft,
  },
  reviewText: {
    ...typography.body,
    color: colors.brandTeal,
    flex: 1,
  },
  section: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    padding: spacing.md,
  },
  sectionTitle: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  list: {
    gap: spacing.xs,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    minHeight: layout.touchTarget,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  subRowChecked: {
    backgroundColor: colors.successSoft,
    borderColor: colors.borderStrong,
  },
  pressed: {
    opacity: 0.72,
  },
  subText: {
    ...typography.body,
    color: colors.textPrimary,
    flex: 1,
  },
  subTextChecked: {
    fontWeight: '600',
  },
  formTitle: {
    marginBottom: spacing.sm,
  },
  offline: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
    marginBottom: spacing.sm,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.sm,
    padding: spacing.xs,
  },
  offlineText: {
    ...typography.caption,
    color: colors.warning,
    flex: 1,
  },
});
