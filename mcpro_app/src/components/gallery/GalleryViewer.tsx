import React from 'react';
import {
  Modal,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, layout, spacing, typography } from '../../theme/tokens';
import { ProgressMedia } from '../../types/models';
import { formatDateId } from '../../utils/formatters';
import { IconButton } from '../common/IconButton';
import { PhotoSurface } from '../common/PhotoSurface';

interface GalleryViewerProps {
  item: ProgressMedia;
  position: number;
  count: number;
  onClose: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
}

export function GalleryViewer({
  item,
  position,
  count,
  onClose,
  onPrevious,
  onNext,
}: GalleryViewerProps) {
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView style={styles.backdrop}>
        <View style={styles.content}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>
              Foto unit {item.unitCode}
            </Text>
            <IconButton
              icon="close"
              label="Tutup foto"
              onPress={onClose}
              variant="inverse"
            />
          </View>
          <View style={styles.photo}>
            <PhotoSurface
              uri={item.imageUrl}
              label={item.caption}
              fit="contain"
              inverse
            />
          </View>
          <ScrollView
            style={styles.details}
            contentContainerStyle={styles.detailContent}
          >
            <Text style={styles.title}>{item.milestoneName}</Text>
            <Text style={styles.text}>{item.caption}</Text>
            <Text style={styles.meta}>
              {formatDateId(item.takenAt)} · {item.takenTimeWib} ·{' '}
              {item.takenBy}
            </Text>
            <Text style={styles.meta}>{item.coordinate.addressLabel}</Text>
            <Text style={styles.meta}>
              {item.coordinate.latitude?.toFixed(5)},{' '}
              {item.coordinate.longitude?.toFixed(5)}
            </Text>
          </ScrollView>
          <View style={styles.controls}>
            {onPrevious ? (
              <IconButton
                icon="chevron-left"
                label="Foto sebelumnya"
                onPress={onPrevious}
                variant="inverse"
              />
            ) : (
              <View style={styles.spacer} />
            )}
            <Text accessibilityLiveRegion="polite" style={styles.meta}>
              {position} / {count}
            </Text>
            {onNext ? (
              <IconButton
                icon="chevron-right"
                label="Foto berikutnya"
                onPress={onNext}
                variant="inverse"
              />
            ) : (
              <View style={styles.spacer} />
            )}
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: colors.hero, flex: 1 },
  content: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: layout.contentWidth,
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    gap: spacing.xs,
  },
  title: { ...typography.h3, color: colors.textInverse, flexShrink: 1 },
  photo: { flex: 1, minHeight: 100 },
  details: { flexGrow: 0, maxHeight: '35%' },
  detailContent: { gap: spacing.xxs, padding: spacing.md },
  text: { ...typography.body, color: colors.textInverse },
  meta: { ...typography.caption, color: colors.heroMuted },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
  },
  spacer: { width: layout.touchTarget },
});
