import React, { useRef } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { fs, open } from 'react-native-blob-util';
import { openApiFile } from '../../services/fileAccess';
import { USE_DUMMY_API } from '../../services/apiClient';
import { colors, spacing, typography } from '../../theme/tokens';
import { PaymentTermin } from '../../types/models';
import { formatDateId, formatRupiah } from '../../utils/formatters';
import { moderateScale } from '../../utils/responsive';
import { AppButton } from '../common/AppButton';
import { hotToast } from '../common/HotToast';
import { SurfaceCard } from '../common/SurfaceCard';
import { StatusBadge } from '../common/StatusBadge';

interface PaymentTerminCardProps {
  termin: PaymentTermin;
  unitCode?: string;
}

const documentTitles = {
  invoice: 'Invoice Tagihan',
  receipt: 'Bukti Pembayaran',
} as const;

const demoFilePrefixes = {
  invoice: 'invoice-tagihan',
  receipt: 'bukti-pembayaran',
} as const;

type PaymentDocument = keyof typeof documentTitles;

export const PaymentTerminCard: React.FC<PaymentTerminCardProps> = ({
  termin,
  unitCode,
}) => {
  const isOpeningDocument = useRef(false);
  const isPaid = termin.status === 'paid';
  const isDueSoon = termin.status === 'due_soon';
  const tone = isPaid ? 'success' : isDueSoon ? 'warning' : 'neutral';
  const label = isPaid ? 'Lunas' : isDueSoon ? 'Jatuh Tempo' : 'Terjadwal';
  const edge = isPaid ? 'success' : isDueSoon ? 'warning' : 'gold';
  const amount = formatRupiah(termin.amount);
  const dueDate = formatDateId(termin.dueDate);

  const openDocument = async (document: PaymentDocument) => {
    if (isOpeningDocument.current) return;

    const url = (
      document === 'invoice' ? termin.invoiceUrl : termin.receiptUrl
    )?.trim();

    isOpeningDocument.current = true;
    try {
      if (url) {
        await openApiFile(url);
      } else if (USE_DUMMY_API) {
        const filename = `${demoFilePrefixes[document]}-${termin.id}.pdf`;
        const isAndroid = Platform.OS === 'android';
        const path = isAndroid
          ? `${fs.dirs.CacheDir}/${filename}`
          : `${fs.dirs.MainBundleDir}/payment-documents/${filename}`;

        if (isAndroid) await fs.cp(fs.asset(filename), path);
        await open.file(path, { mime: 'application/pdf' });
      } else {
        hotToast.info('Dokumen belum tersedia', documentTitles[document]);
      }
    } catch {
      hotToast.error('Dokumen gagal dibuka', 'Coba lagi dalam beberapa saat.');
    } finally {
      isOpeningDocument.current = false;
    }
  };

  return (
    <SurfaceCard variant="elevated" accentEdge={edge} style={styles.card}>
      <View style={styles.topRow}>
        <Text style={styles.title}>{termin.label}</Text>
        <StatusBadge label={label} tone={tone} />
      </View>
      {unitCode ? <Text style={styles.meta}>Unit {unitCode}</Text> : null}
      <Text style={styles.amount}>{amount}</Text>
      <View style={styles.metaRow}>
        <Text style={styles.meta}>Tahap {termin.linkedMilestone}</Text>
        <Text style={styles.meta}>Jatuh tempo {dueDate}</Text>
      </View>
      <View style={styles.actions}>
        <AppButton
          label={documentTitles.invoice}
          icon="file-pdf-box"
          variant="secondary"
          compact
          onPress={() => openDocument('invoice')}
          style={styles.action}
        />
        {isPaid && (
          <AppButton
            label={documentTitles.receipt}
            icon="receipt"
            variant="teal"
            compact
            onPress={() => openDocument('receipt')}
            style={styles.action}
          />
        )}
      </View>
    </SurfaceCard>
  );
};

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.xs,
  },
  title: {
    ...typography.h3,
    fontSize: moderateScale(13.5),
    color: colors.textPrimary,
    flex: 1,
  },
  amount: {
    fontSize: moderateScale(17),
    fontWeight: '800',
    color: colors.brandGold,
    marginTop: 6,
  },
  metaRow: {
    marginTop: 6,
    gap: 2,
  },
  meta: {
    fontSize: moderateScale(11.5),
    color: colors.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  action: {
    flexBasis: 145,
    flexGrow: 1,
    flexShrink: 1,
  },
});
