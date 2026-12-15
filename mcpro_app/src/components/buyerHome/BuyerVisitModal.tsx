import React, { useState } from 'react';
import { PropertyUnit, SiteVisitRequest } from '../../types/models';
import { getTodayIso } from '../../utils/formatters';
import { AppButton } from '../common/AppButton';
import { ChoiceGroup } from '../common/ChoiceGroup';
import { DatePickerField } from '../common/DatePickerField';
import { FormError } from '../common/FormError';
import { FormInput } from '../common/FormInput';
import { FormSheet } from '../common/FormSheet';

const timeSlots: SiteVisitRequest['timeSlot'][] = [
  '09:00 - 11:00 WIB',
  '13:00 - 15:00 WIB',
  '15:00 - 17:00 WIB',
];

interface BuyerVisitModalProps {
  visible: boolean;
  units: PropertyUnit[];
  onClose: () => void;
  onSubmit: (payload: {
    unitId: string;
    unitCode: string;
    visitDate: string;
    timeSlot: SiteVisitRequest['timeSlot'];
    visitorCount: number;
    notes: string;
  }) => Promise<boolean>;
}

export function BuyerVisitModal({
  visible,
  units,
  onClose,
  onSubmit,
}: BuyerVisitModalProps) {
  const [unitId, setUnitId] = useState('');
  const [visitDate, setVisitDate] = useState(getTodayIso);
  const [timeSlot, setTimeSlot] = useState(timeSlots[0]);
  const [visitorCount, setVisitorCount] = useState('2');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const unit = units.find(item => item.id === unitId) ?? units[0];

  const handleSave = async () => {
    if (!unit) return;

    const count = Number(visitorCount);
    if (!Number.isSafeInteger(count) || count < 1) {
      setError('Masukkan jumlah pengunjung minimal 1 orang.');
      return;
    }
    if (visitDate < getTodayIso()) {
      setError('Pilih tanggal mulai hari ini.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const saved = await onSubmit({
        unitId: unit.id,
        unitCode: unit.code,
        visitDate,
        timeSlot,
        visitorCount: count,
        notes: notes.trim() || 'Kunjungan pantau progres bangunan.',
      }).catch(() => false);
      if (saved) {
        setNotes('');
        onClose();
      } else {
        setError('Permintaan belum terkirim. Coba kembali.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormSheet
      visible={visible}
      title="Jadwalkan kunjungan"
      onClose={() => {
        setError('');
        onClose();
      }}
    >
      <ChoiceGroup
        label="Unit"
        options={units.map(item => ({ value: item.id, label: item.code }))}
        value={unit?.id ?? ''}
        onChange={setUnitId}
      />
      <DatePickerField
        label="Tanggal kunjungan"
        value={visitDate}
        onChange={setVisitDate}
      />
      <ChoiceGroup
        label="Waktu kunjungan"
        options={timeSlots.map(value => ({ value, label: value }))}
        value={timeSlot}
        onChange={setTimeSlot}
      />
      <FormInput
        label="Jumlah pengunjung"
        placeholder="Contoh: 2"
        value={visitorCount}
        onChangeText={setVisitorCount}
        icon="account-group-outline"
        keyboardType="number-pad"
      />
      <FormInput
        label="Catatan kunjungan (opsional)"
        placeholder="Catatan untuk tim lapangan (opsional)"
        value={notes}
        onChangeText={setNotes}
        icon="note-text-outline"
        multiline
        numberOfLines={3}
      />
      <FormError message={error} />
      <AppButton
        label="Kirim permintaan kunjungan"
        icon="calendar-check"
        onPress={handleSave}
        loading={submitting}
        disabled={!unit}
      />
    </FormSheet>
  );
}
