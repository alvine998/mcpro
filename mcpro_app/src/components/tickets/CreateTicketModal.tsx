import React, { useState } from 'react';
import { ComplaintTicket, PropertyUnit } from '../../types/models';
import { getTodayIso } from '../../utils/formatters';
import { AppButton } from '../common/AppButton';
import { ChoiceGroup } from '../common/ChoiceGroup';
import { DatePickerField } from '../common/DatePickerField';
import { FormError } from '../common/FormError';
import { FormInput } from '../common/FormInput';
import { FormSheet } from '../common/FormSheet';

const categories: ComplaintTicket['category'][] = [
  'Kualitas Bangunan',
  'Jadwal Progres',
  'Dokumen',
  'Lainnya',
];

interface CreateTicketModalProps {
  visible: boolean;
  units: PropertyUnit[];
  onClose: () => void;
  onSubmit: (payload: {
    unitId: string;
    unitCode: string;
    category: ComplaintTicket['category'];
    title: string;
    description: string;
    targetDate: string;
    priority: ComplaintTicket['priority'];
  }) => Promise<boolean>;
}

export function CreateTicketModal({
  visible,
  units,
  onClose,
  onSubmit,
}: CreateTicketModalProps) {
  const [unitId, setUnitId] = useState('');
  const [category, setCategory] = useState(categories[0]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [targetDate, setTargetDate] = useState(getTodayIso);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const unit = units.find(item => item.id === unitId) ?? units[0];

  const handleCreate = async () => {
    if (!unit) return;
    if (!title.trim() || !description.trim()) {
      setError('Isi judul dan deskripsi tiket.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const saved = await onSubmit({
        unitId: unit.id,
        unitCode: unit.code,
        category,
        title: title.trim(),
        description: description.trim(),
        targetDate,
        priority: 'medium',
      }).catch(() => false);
      if (saved) {
        setTitle('');
        setDescription('');
        onClose();
      } else {
        setError('Tiket belum terkirim. Coba kembali.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <FormSheet
      visible={visible}
      title="Buat tiket bantuan"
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
      <ChoiceGroup
        label="Kategori"
        options={categories.map(value => ({ value, label: value }))}
        value={category}
        onChange={setCategory}
      />
      <FormInput
        label="Judul tiket"
        placeholder="Contoh: Retak pada dinding kamar utama"
        value={title}
        onChangeText={setTitle}
        icon="text-short"
      />
      <FormInput
        label="Deskripsi"
        placeholder="Jelaskan kendala atau permintaan Anda"
        value={description}
        onChangeText={setDescription}
        icon="text-box-outline"
        multiline
        numberOfLines={3}
      />
      <DatePickerField
        label="Tanggal penyelesaian yang diharapkan"
        value={targetDate}
        onChange={setTargetDate}
      />
      <FormError message={error} />
      <AppButton
        label="Kirim tiket"
        icon="send-outline"
        onPress={handleCreate}
        loading={loading}
        disabled={!unit}
      />
    </FormSheet>
  );
}
