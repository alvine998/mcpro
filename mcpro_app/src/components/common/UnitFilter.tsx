import React from 'react';
import { PropertyUnit } from '../../types/models';
import { ChoiceGroup } from './ChoiceGroup';

interface UnitFilterProps {
  units: readonly PropertyUnit[];
  value: string;
  onChange: (unitId: string) => void;
}

export function UnitFilter({ units, value, onChange }: UnitFilterProps) {
  if (units.length < 2) return null;

  return (
    <ChoiceGroup
      horizontal
      label="Unit"
      options={[
        { value: '', label: 'Semua unit' },
        ...units.map(unit => ({ value: unit.id, label: unit.code })),
      ]}
      value={value}
      onChange={onChange}
    />
  );
}
