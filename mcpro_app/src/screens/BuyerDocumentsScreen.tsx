import React, { useState } from 'react';
import { ChoiceGroup } from '../components/common/ChoiceGroup';
import { EmptyState } from '../components/common/EmptyState';
import { RefreshableScrollView } from '../components/common/RefreshableScrollView';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { SectionHeading } from '../components/common/SectionHeading';
import { UnitFilter } from '../components/common/UnitFilter';
import { DocumentItemCard } from '../components/documents/DocumentItemCard';
import { PaymentTerminCard } from '../components/documents/PaymentTerminCard';
import { useAppContext } from '../context/AppContext';

const sections = [
  { value: 'documents', label: 'Dokumen' },
  { value: 'payments', label: 'Pembayaran' },
] as const;

export function BuyerDocumentsScreen() {
  const { documents, payments, units, isLoading } = useAppContext();
  const [section, setSection] =
    useState<(typeof sections)[number]['value']>('documents');
  const [unitId, setUnitId] = useState('');
  const activeUnitId =
    units.length > 1 && units.some(unit => unit.id === unitId) ? unitId : '';
  const visibleDocuments = documents.filter(
    doc => !activeUnitId || doc.unitId === activeUnitId,
  );
  const visiblePayments = payments
    .filter(payment => !activeUnitId || payment.unitId === activeUnitId)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const showDocuments = section === 'documents';
  const count = showDocuments
    ? visibleDocuments.length
    : visiblePayments.length;
  const unitCodes = new Map(units.map(unit => [unit.id, unit.code]));

  return (
    <>
      <ScreenHeader
        title="Dokumen & termin"
        subtitle="Arsip unit dan jadwal pembayaran"
      />
      <RefreshableScrollView>
        <ChoiceGroup
          options={sections}
          value={section}
          onChange={setSection}
          segmented
        />
        <UnitFilter units={units} value={activeUnitId} onChange={setUnitId} />
        <SectionHeading
          title={showDocuments ? 'Dokumen unit' : 'Jadwal pembayaran'}
          detail={`${count} ${showDocuments ? 'dokumen' : 'termin'}`}
        />
        {showDocuments
          ? visibleDocuments.map(doc => (
              <DocumentItemCard
                key={doc.id}
                doc={doc}
                unitCode={unitCodes.get(doc.unitId ?? '')}
              />
            ))
          : visiblePayments.map(termin => (
              <PaymentTerminCard
                key={termin.id}
                termin={termin}
                unitCode={unitCodes.get(termin.unitId)}
              />
            ))}
        {count === 0 && (
          <EmptyState
            icon={showDocuments ? 'file-document-outline' : 'calendar-outline'}
            title={
              showDocuments
                ? 'Belum ada dokumen'
                : 'Belum ada jadwal pembayaran'
            }
            description={
              showDocuments
                ? 'Dokumen akan tampil setelah diterbitkan.'
                : 'Jadwal termin akan tampil saat tersedia.'
            }
            loading={isLoading}
          />
        )}
      </RefreshableScrollView>
    </>
  );
}
