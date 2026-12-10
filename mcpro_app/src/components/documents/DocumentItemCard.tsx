import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { openApiFile } from '../../services/fileAccess';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { UnitDocument } from '../../types/models';
import { formatDateId } from '../../utils/formatters';
import { moderateScale, scale } from '../../utils/responsive';
import { AppIcon } from '../common/AppIcon';
import { SurfaceCard } from '../common/SurfaceCard';
import { IconButton } from '../common/IconButton';
import { hotToast } from '../common/HotToast';
import { StatusBadge } from '../common/StatusBadge';

interface DocumentItemCardProps {
  doc: UnitDocument;
  unitCode?: string;
}

export const DocumentItemCard: React.FC<DocumentItemCardProps> = ({
  doc,
  unitCode,
}) => {
  const openDocument = async () => {
    try {
      if (!doc.fileUrl.trim()) {
        hotToast.info('Dokumen belum tersedia', doc.title);
        return;
      }
      await openApiFile(doc.fileUrl.trim());
    } catch {
      hotToast.error('Dokumen gagal dibuka', 'Periksa koneksi dan coba lagi.');
    }
  };

  return (
    <SurfaceCard variant="elevated" accentEdge="gold" style={styles.card}>
      <View style={styles.row}>
        <View style={styles.iconBox}>
          <AppIcon name="file-pdf-box" size={24} color={colors.brandGold} />
        </View>
        <View style={styles.info}>
          <View style={styles.titleRow}>
            <StatusBadge label={doc.category} tone="gold" />
            {doc.verified ? <StatusBadge label="Resmi" tone="success" /> : null}
          </View>
          <Text style={styles.title}>{doc.title}</Text>
          <Text style={styles.meta}>
            {[unitCode, doc.fileSize, formatDateId(doc.uploadedAt)]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        <IconButton
          icon="open-in-new"
          label={`Buka ${doc.title}`}
          onPress={openDocument}
        />
      </View>
    </SurfaceCard>
  );
};

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconBox: {
    width: scale(44),
    height: scale(44),
    borderRadius: radius.md,
    backgroundColor: colors.brandGoldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 4,
  },
  title: {
    ...typography.h3,
    fontSize: moderateScale(13.5),
    color: colors.textPrimary,
  },
  meta: {
    fontSize: moderateScale(11.5),
    color: colors.textMuted,
    marginTop: 2,
  },
});
