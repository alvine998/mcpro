import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import { AppButton } from '../components/common/AppButton';
import { ChoiceGroup } from '../components/common/ChoiceGroup';
import { EmptyState } from '../components/common/EmptyState';
import { RefreshableScrollView } from '../components/common/RefreshableScrollView';
import { ScreenHeader } from '../components/common/ScreenHeader';
import { SectionHeading } from '../components/common/SectionHeading';
import { CreateTicketModal } from '../components/tickets/CreateTicketModal';
import { TicketCard } from '../components/tickets/TicketCard';
import { useAppContext } from '../context/AppContext';
import { spacing } from '../theme/tokens';

const filters = [
  { value: 'all', label: 'Semua' },
  { value: 'active', label: 'Aktif' },
  { value: 'resolved', label: 'Selesai' },
] as const;

export function BuyerTicketsScreen() {
  const { tickets, units, isLoading, createTicket } = useAppContext();
  const [filter, setFilter] =
    useState<(typeof filters)[number]['value']>('all');
  const [modalVisible, setModalVisible] = useState(false);
  const visibleTickets = tickets.filter(
    ticket =>
      filter === 'all' ||
      (filter === 'resolved'
        ? ticket.status === 'resolved'
        : ticket.status !== 'resolved'),
  );

  return (
    <>
      <ScreenHeader
        title="Tiket bantuan"
        subtitle="Ajukan dan pantau permintaan terkait unit Anda"
      />
      <RefreshableScrollView>
        <AppButton
          label="Buat tiket"
          icon="plus"
          onPress={() => setModalVisible(true)}
          disabled={!units.length}
          style={styles.action}
        />
        <ChoiceGroup
          options={filters}
          value={filter}
          onChange={setFilter}
          segmented
        />
        <SectionHeading
          title="Riwayat tiket"
          detail={`${visibleTickets.length} tiket`}
        />
        {visibleTickets.map(ticket => (
          <TicketCard key={ticket.id} ticket={ticket} />
        ))}
        {!visibleTickets.length && (
          <EmptyState
            icon="ticket-confirmation-outline"
            title={
              filter === 'all'
                ? 'Belum ada tiket'
                : 'Tidak ada tiket dalam status ini'
            }
            description={
              units.length
                ? 'Tiket terkait unit Anda akan tampil di sini.'
                : 'Anda dapat membuat tiket setelah memiliki unit terdaftar.'
            }
            loading={isLoading}
          />
        )}
      </RefreshableScrollView>
      <CreateTicketModal
        visible={modalVisible}
        units={units}
        onClose={() => setModalVisible(false)}
        onSubmit={async payload => {
          const saved = await createTicket(payload);
          if (saved) setFilter('all');
          return saved;
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({ action: { marginBottom: spacing.md } });
