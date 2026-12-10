import React from 'react';
import { PropertyUnit } from '../../types/models';
import { StatusBadge } from './StatusBadge';

export function UnitScheduleBadge({
  scheduleStatus,
  delayDays,
}: Pick<PropertyUnit, 'scheduleStatus' | 'delayDays'>) {
  const status = {
    completed: { label: 'Selesai', tone: 'success' },
    delayed: { label: `Terlambat ${delayDays} hari`, tone: 'danger' },
    on_track: { label: 'Sesuai jadwal', tone: 'success' },
    not_started: { label: 'Belum dimulai', tone: 'neutral' },
  } as const;

  return <StatusBadge {...status[scheduleStatus]} />;
}
