import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { ComplaintTicket } from '../../types/models';
import { formatDateId } from '../../utils/formatters';
import { moderateScale } from '../../utils/responsive';
import { AppIcon } from '../common/AppIcon';
import { SurfaceCard } from '../common/SurfaceCard';
import { StatusBadge } from '../common/StatusBadge';

interface TicketCardProps {
  ticket: ComplaintTicket;
}

export const TicketCard: React.FC<TicketCardProps> = ({ ticket }) => {
  const tone =
    ticket.status === 'resolved'
      ? 'success'
      : ticket.status === 'in_progress'
      ? 'warning'
      : 'info';
  const statusLabel =
    ticket.status === 'resolved'
      ? 'Selesai'
      : ticket.status === 'in_progress'
      ? 'Diproses'
      : 'Terbuka';

  const edge =
    ticket.status === 'resolved'
      ? 'success'
      : ticket.status === 'in_progress'
      ? 'warning'
      : 'teal';

  return (
    <SurfaceCard variant="elevated" accentEdge={edge} style={styles.card}>
      <View style={styles.topRow}>
        <StatusBadge
          label={`${ticket.ticketCode} • ${ticket.unitCode}`}
          tone="gold"
        />
        <StatusBadge label={statusLabel} tone={tone} />
      </View>

      <Text style={styles.title}>{ticket.title}</Text>
      <Text style={styles.desc}>{ticket.description}</Text>

      <View style={styles.metaRow}>
        <Text style={styles.meta}>Kategori: {ticket.category}</Text>
        <Text style={styles.meta}>
          Target Selesai: {formatDateId(ticket.targetDate)}
        </Text>
      </View>

      {ticket.lastReply ? (
        <View style={styles.replyBox}>
          <AppIcon
            name="message-reply-text"
            size={14}
            color={colors.brandTeal}
          />
          <Text style={styles.replyText}>
            {ticket.assignedTo}: {ticket.lastReply}
          </Text>
        </View>
      ) : null}
    </SurfaceCard>
  );
};

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.sm + 2,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.h3,
    fontSize: moderateScale(14.5),
    color: colors.textPrimary,
  },
  desc: {
    ...typography.body,
    fontSize: moderateScale(12.5),
    color: colors.textSecondary,
    marginTop: 4,
  },
  metaRow: {
    marginTop: spacing.xs + 2,
    gap: 2,
  },
  meta: {
    fontSize: moderateScale(11.5),
    color: colors.textMuted,
  },
  replyBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    marginTop: spacing.sm,
    padding: spacing.xs + 2,
    borderRadius: radius.sm,
    backgroundColor: colors.brandTealSoft,
  },
  replyText: {
    flex: 1,
    fontSize: moderateScale(11.5),
    color: colors.brandTeal,
    lineHeight: 16,
  },
});
