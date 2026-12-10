import React, { useMemo, useState } from 'react';
import {
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  colors,
  layout,
  radius,
  spacing,
  typography,
} from '../../theme/tokens';
import { formatDateId, getTodayIso } from '../../utils/formatters';
import { moderateScale } from '../../utils/responsive';
import { AppIcon } from './AppIcon';
import { AppButton } from './AppButton';
import { IconButton } from './IconButton';

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const WEEKDAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

interface DatePickerFieldProps {
  label: string;
  value: string; // YYYY-MM-DD
  onChange: (isoDate: string) => void;
  helperText?: string;
}

const parseIso = (
  iso: string,
): { year: number; month: number; day: number } => {
  const parts = iso.split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return { year: parts[0], month: parts[1] - 1, day: parts[2] };
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth(),
    day: now.getDate(),
  };
};

const toIso = (year: number, month: number, day: number): string => {
  const mm = String(month + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
};

export const DatePickerField: React.FC<DatePickerFieldProps> = ({
  label,
  value,
  onChange,
  helperText,
}) => {
  const parsed = useMemo(() => parseIso(value), [value]);
  const [visible, setVisible] = useState(false);
  const [viewYear, setViewYear] = useState(parsed.year);
  const [viewMonth, setViewMonth] = useState(parsed.month);
  const [selectedIso, setSelectedIso] = useState(value);

  const openModal = () => {
    Keyboard.dismiss();
    const cur = parseIso(value);
    setViewYear(cur.year);
    setViewMonth(cur.month);
    setSelectedIso(value);
    setVisible(true);
  };

  const changeMonth = (delta: number) => {
    let nextMonth = viewMonth + delta;
    let nextYear = viewYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear -= 1;
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear += 1;
    }
    setViewMonth(nextMonth);
    setViewYear(nextYear);
  };

  const weeks = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const weekCount = Math.ceil((firstWeekday + totalDays) / 7);

    return Array.from({ length: weekCount }, (_week, week) =>
      WEEKDAYS_ID.map((_, weekday) => {
        const day = week * 7 + weekday - firstWeekday + 1;
        return day >= 1 && day <= totalDays ? day : null;
      }),
    );
  }, [viewYear, viewMonth]);

  const todayIso = getTodayIso();
  const closeModal = () => setVisible(false);

  const confirmDate = () => {
    onChange(selectedIso);
    closeModal();
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${formatDateId(value)}`}
        onPress={openModal}
        style={({ pressed }) => [
          styles.selectorBox,
          pressed && styles.selectorPressed,
        ]}
      >
        <AppIcon
          name="calendar-month-outline"
          size={18}
          color={colors.brandTeal}
        />
        <Text style={styles.valueText}>{formatDateId(value)}</Text>
        <AppIcon name="chevron-down" size={18} color={colors.textMuted} />
      </Pressable>
      {helperText ? <Text style={styles.helper}>{helperText}</Text> : null}

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={closeModal}
      >
        <SafeAreaView style={styles.backdrop}>
          <Pressable
            accessible={false}
            importantForAccessibility="no"
            onPress={closeModal}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.modalCard} accessibilityViewIsModal>
            <View style={styles.modalHeader}>
              <Text accessibilityRole="header" style={styles.modalTitle}>
                {label}
              </Text>
              <IconButton
                icon="close"
                label="Tutup kalender"
                onPress={closeModal}
              />
            </View>

            <ScrollView
              style={styles.calendarScroll}
              contentContainerStyle={styles.calendarBody}
            >
              <View style={styles.monthNav}>
                <IconButton
                  icon="chevron-left"
                  label="Bulan sebelumnya"
                  onPress={() => changeMonth(-1)}
                />
                <Text
                  accessibilityLiveRegion="polite"
                  style={styles.monthLabel}
                >
                  {MONTHS_ID[viewMonth]} {viewYear}
                </Text>
                <IconButton
                  icon="chevron-right"
                  label="Bulan berikutnya"
                  onPress={() => changeMonth(1)}
                />
              </View>

              <View style={styles.weekdayRow}>
                {WEEKDAYS_ID.map(day => (
                  <Text key={day} style={styles.weekdayText}>
                    {day}
                  </Text>
                ))}
              </View>

              {weeks.map((week, index) => (
                <View key={index} style={styles.weekRow}>
                  {week.map((day, weekday) => {
                    const key = WEEKDAYS_ID[weekday];
                    if (day === null) {
                      return <View key={key} style={styles.dayCell} />;
                    }

                    const cellIso = toIso(viewYear, viewMonth, day);
                    const isSelected = cellIso === selectedIso;
                    const isToday = cellIso === todayIso;
                    const formattedDate = formatDateId(cellIso);

                    return (
                      <Pressable
                        key={key}
                        accessibilityRole="button"
                        accessibilityLabel={
                          isToday ? `Hari ini, ${formattedDate}` : formattedDate
                        }
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => setSelectedIso(cellIso)}
                        style={styles.dayCell}
                      >
                        {({ pressed }) => (
                          <View
                            style={[
                              styles.dayMarker,
                              isToday && styles.dayMarkerToday,
                              pressed && styles.dayMarkerPressed,
                              isSelected && styles.dayMarkerSelected,
                            ]}
                          >
                            <Text
                              style={[
                                styles.dayText,
                                isToday && styles.dayTextToday,
                                isSelected && styles.dayTextSelected,
                              ]}
                            >
                              {day}
                            </Text>
                          </View>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </ScrollView>

            <View style={styles.modalFooter}>
              <Text style={styles.selectedPreview}>
                Dipilih: {formatDateId(selectedIso)}
              </Text>
              <AppButton
                label="Pilih Tanggal"
                icon="check"
                onPress={confirmDate}
                compact
              />
            </View>
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.sm + 2,
  },
  label: {
    ...typography.caption,
    fontSize: moderateScale(12),
    color: colors.textSecondary,
    marginBottom: 6,
    fontWeight: '600',
  },
  selectorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: layout.touchTarget,
    backgroundColor: colors.field,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm + 2,
    gap: spacing.xs + 2,
  },
  selectorPressed: {
    backgroundColor: colors.brandTealSoft,
    borderColor: colors.brandTeal,
  },
  valueText: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: moderateScale(14),
    fontWeight: '500',
  },
  helper: {
    ...typography.micro,
    fontSize: moderateScale(11),
    color: colors.textMuted,
    marginTop: 5,
    fontWeight: '400',
  },
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    padding: spacing.sm,
  },
  modalCard: {
    backgroundColor: colors.surface,
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    flexShrink: 1,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  modalTitle: {
    ...typography.h2,
    color: colors.textPrimary,
    flex: 1,
  },
  calendarScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  calendarBody: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
    marginHorizontal: spacing.xxs,
  },
  monthLabel: {
    ...typography.h3,
    flex: 1,
    textAlign: 'center',
    color: colors.brandTeal,
  },
  weekdayRow: {
    flexDirection: 'row',
    paddingVertical: spacing.xs,
  },
  weekdayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: moderateScale(12),
    fontWeight: '600',
    color: colors.textMuted,
    includeFontPadding: false,
  },
  weekRow: {
    flexDirection: 'row',
  },
  dayCell: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayMarker: {
    minWidth: 36,
    minHeight: 36,
    maxWidth: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxs,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  dayMarkerToday: {
    borderColor: colors.brandTeal,
  },
  dayMarkerPressed: {
    backgroundColor: colors.brandTealSoft,
  },
  dayMarkerSelected: {
    backgroundColor: colors.brandTeal,
  },
  dayText: {
    fontSize: moderateScale(14),
    color: colors.textPrimary,
    fontWeight: '500',
    includeFontPadding: false,
    fontVariant: ['tabular-nums'],
  },
  dayTextToday: {
    color: colors.brandTeal,
    fontWeight: '700',
  },
  dayTextSelected: {
    color: colors.textInverse,
    fontWeight: '700',
  },
  modalFooter: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  selectedPreview: {
    ...typography.bodyMedium,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
