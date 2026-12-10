import React, { useState } from 'react';
import { PropertyUnit } from '../../types/models';
import { AppButton } from '../common/AppButton';
import { ChoiceGroup } from '../common/ChoiceGroup';
import { FormError } from '../common/FormError';
import { FormInput } from '../common/FormInput';
import { FormSheet } from '../common/FormSheet';

interface BulkUpdateModalProps {
  visible: boolean;
  units: PropertyUnit[];
  onClose: () => void;
  onSubmit: (params: {
    blockName: string;
    stageOrder: number;
    progressPercent: number;
    notes: string;
  }) => Promise<boolean>;
}

export function BulkUpdateModal({
  visible,
  units,
  onClose,
  onSubmit,
}: BulkUpdateModalProps) {
  const [block, setBlock] = useState('');
  const [stageOrder, setStageOrder] = useState(0);
  const [percent, setPercent] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const blocks = [...new Set(units.map(unit => unit.blockName))];
  const activeBlock = blocks.includes(block) ? block : blocks[0];
  const blockUnits = units.filter(unit => unit.blockName === activeBlock);
  const options = (blockUnits[0]?.milestones ?? [])
    .filter(stage =>
      blockUnits.every(unit =>
        unit.milestones.some(
          item => item.order === stage.order && item.name === stage.name,
        ),
      ),
    )
    .map(stage => ({
      value: stage.order,
      label: `${stage.order}. ${stage.name}`,
    }));
  const activeStage =
    options.find(option => option.value === stageOrder) ?? options[0];

  const handleApply = async () => {
    if (!activeBlock || !activeStage) return;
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
    setLoading(true);
    try {
      const saved = await onSubmit({
        blockName: activeBlock,
        stageOrder: activeStage.value,
        progressPercent: value,
        notes: notes.trim() || 'Pembaruan progres satu blok.',
      }).catch(() => false);
      if (saved) {
        setPercent('');
        setNotes('');
        onClose();
      } else {
        setError('Perubahan belum tersimpan. Coba kembali.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <FormSheet
      visible={visible}
      title="Perbarui satu blok"
      onClose={() => {
        setError('');
        onClose();
      }}
    >
      <ChoiceGroup
        label="Blok"
        options={blocks.map(value => ({ value, label: value }))}
        value={activeBlock ?? ''}
        onChange={value => {
          setBlock(value);
          setStageOrder(0);
        }}
      />
      {options.length > 0 ? (
        <ChoiceGroup
          label="Tahap konstruksi"
          options={options}
          value={activeStage?.value ?? 0}
          onChange={setStageOrder}
        />
      ) : (
        <FormError message="Tidak ada tahap yang sama pada semua unit di blok ini." />
      )}
      <FormInput
        label="Progres (%)"
        value={percent}
        onChangeText={setPercent}
        keyboardType="number-pad"
        helperText={`Progres ini diterapkan ke ${blockUnits.length} unit di blok terpilih.`}
      />
      <FormInput
        label="Catatan (opsional)"
        value={notes}
        onChangeText={setNotes}
        multiline
        numberOfLines={2}
      />
      <FormError message={error} />
      <AppButton
        label="Terapkan ke blok"
        icon="check"
        onPress={handleApply}
        loading={loading}
        disabled={!activeStage}
      />
    </FormSheet>
  );
}
