import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Text } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';

interface ChatDateJumpProps {
  dateKey: string;
  label: string;
  onSelectDate: (dateKey: string) => void;
}

const CALENDAR_WIDTH = 300;
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function parseDateKey(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function toDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function ChatDateJump({ dateKey, label, onSelectDate }: ChatDateJumpProps) {
  const colors = useColors();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const anchorRef = useRef<React.ComponentRef<typeof View>>(null);
  const [visible, setVisible] = useState(false);
  const [month, setMonth] = useState(() => {
    const selected = parseDateKey(dateKey);
    return new Date(selected.getFullYear(), selected.getMonth(), 1);
  });
  const [anchor, setAnchor] = useState({ x: 0, y: 0, width: 0, height: 0 });

  const today = new Date();
  const todayKey = toDateKey(today);
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const firstWeekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const weekCount = Math.ceil((firstWeekday + daysInMonth) / 7);
  const calendarHeight = 318 - (6 - weekCount) * 36;
  const dayCells = Array.from({ length: weekCount * 7 }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day >= 1 && day <= daysInMonth ? day : null;
  });
  const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
  const currentMonthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const canGoForward = monthKey < currentMonthKey;

  const openCalendar = () => {
    const selected = parseDateKey(dateKey);
    setMonth(new Date(selected.getFullYear(), selected.getMonth(), 1));
    anchorRef.current?.measureInWindow((x, y, measuredWidth, measuredHeight) => {
      setAnchor({ x, y, width: measuredWidth, height: measuredHeight });
      setVisible(true);
    });
  };

  const calendarWidth = Math.min(CALENDAR_WIDTH, screenWidth - 24);
  const calendarLeft = Math.max(12, Math.min(
    screenWidth - calendarWidth - 12,
    anchor.x + (anchor.width - calendarWidth) / 2,
  ));
  const calendarTop = anchor.y >= calendarHeight + 16
    ? anchor.y - calendarHeight - 8
    : Math.min(screenHeight - calendarHeight - 12, anchor.y + anchor.height + 8);

  return (
    <>
      <View ref={anchorRef} collapsable={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Choose a date, currently ${dateKey}`}
          onPress={openCalendar}
          style={[styles.dateChip, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <Text style={[styles.dateChipText, { color: colors.mutedForeground }]}>{label}</Text>
        </Pressable>
      </View>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        statusBarTranslucent={Platform.OS === 'android'}
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.modalRoot}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setVisible(false)} />
          <View style={[styles.calendarCard, { width: calendarWidth, height: calendarHeight, left: calendarLeft, top: calendarTop, backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.monthHeader}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                onPress={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))}
                style={styles.monthArrow}
              >
                <Ionicons name="chevron-back" size={18} color={colors.foreground} />
              </Pressable>
              <Text style={[styles.monthTitle, { color: colors.foreground }]}>
                {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next month"
                disabled={!canGoForward}
                onPress={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))}
                style={[styles.monthArrow, !canGoForward && styles.disabledArrow]}
              >
                <Ionicons name="chevron-forward" size={18} color={canGoForward ? colors.foreground : colors.mutedForeground} />
              </Pressable>
            </View>

            <View style={styles.calendarGrid}>
              {WEEKDAYS.map((weekday, index) => (
                <View key={`${weekday}-${index}`} style={styles.calendarCell}>
                  <Text style={[styles.weekdayText, { color: colors.mutedForeground }]}>{weekday}</Text>
                </View>
              ))}
              {dayCells.map((day, index) => {
                if (day === null) return <View key={`blank-${index}`} style={styles.calendarCell} />;
                const cellDate = new Date(month.getFullYear(), month.getMonth(), day);
                const cellDateKey = toDateKey(cellDate);
                const isSelected = cellDateKey === dateKey;
                const isToday = cellDateKey === todayKey;
                const isFuture = cellDateKey > todayKey;
                return (
                  <Pressable
                    key={cellDateKey}
                    accessibilityRole="button"
                    accessibilityLabel={cellDate.toLocaleDateString(undefined, { dateStyle: 'full' })}
                    disabled={isFuture}
                    onPress={() => {
                      setVisible(false);
                      onSelectDate(cellDateKey);
                    }}
                    style={[
                      styles.calendarCell,
                      styles.dayCell,
                      isSelected && { backgroundColor: colors.primary },
                      isToday && !isSelected && { borderWidth: 1, borderColor: colors.primary },
                      isFuture && styles.futureDay,
                    ]}
                  >
                    <Text style={[styles.dayText, { color: isSelected ? colors.primaryForeground : colors.foreground }]}>{day}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  dateChip: {
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
  },
  dateChipText: { fontSize: 12, fontWeight: '600' },
  modalRoot: { flex: 1 },
  calendarCard: {
    position: 'absolute',
    padding: 12,
    borderWidth: 1,
    borderRadius: 18,
    shadowColor: '#000000',
    shadowOpacity: 0.24,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  monthHeader: { height: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 },
  monthArrow: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  disabledArrow: { opacity: 0.45 },
  monthTitle: { fontSize: 15, fontWeight: '700' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarCell: { width: '14.2857%', height: 36, alignItems: 'center', justifyContent: 'center' },
  weekdayText: { fontSize: 11, fontWeight: '600' },
  dayCell: { position: 'relative', borderRadius: 11 },
  dayText: { fontSize: 13, fontWeight: '500' },
  futureDay: { opacity: 0.3 },
});

