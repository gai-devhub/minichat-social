import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useThemePreference, type ChatTickStyle } from '@/context/theme-context';

export interface TickOptionMeta {
  id: ChatTickStyle;
  label: string;
  description: string;
}

export const CHAT_TICK_OPTIONS: TickOptionMeta[] = [
  { id: 'classic', label: 'Classic', description: 'Single & blue double checks' },
  { id: 'accent_double', label: 'Accent', description: 'Accent double checkmarks' },
  { id: 'circle_check', label: 'Circle', description: 'Filled checkmark circle' },
  { id: 'dots', label: 'Dots', description: 'Single & double status dots' },
  { id: 'eye', label: 'Seen Eye', description: 'Check for sent, eye when read' },
  { id: 'text', label: 'Text', description: 'Clear Sent and Read words' },
  { id: 'emerald', label: 'Emerald', description: 'Fresh emerald green double checks' },
  { id: 'gold', label: 'Gold', description: 'Warm gold double checks' },
  { id: 'violet', label: 'Violet', description: 'Royal violet double checks' },
  { id: 'double_circle', label: 'Rings', description: 'Outline ring to filled target' },
  { id: 'square_check', label: 'Squircle', description: 'Filled squircle checkbox' },
  { id: 'shield', label: 'Shield', description: 'Verified shield checkmark' },
  { id: 'heart', label: 'Heart', description: 'Outline heart to filled heart' },
  { id: 'star', label: 'Star', description: 'Outline star to filled star' },
  { id: 'sparkle', label: 'Sparkle', description: 'Subtle sparkle when seen' },
  { id: 'bolt', label: 'Flash', description: 'Lightning bolt when read' },
  { id: 'flame', label: 'Flame', description: 'Warm flame when read' },
  { id: 'paper_plane', label: 'Plane', description: 'Paper plane delivery icon' },
  { id: 'lock', label: 'Locked', description: 'Encrypted lock indicator' },
  { id: 'ribbon', label: 'Ribbon', description: 'Ribbon badge when seen' },
  { id: 'bars', label: 'Bars', description: 'Minimal signal bars' },
  { id: 'pill', label: 'Pill', description: 'Compact checkmark pill' },
  { id: 'seen_text', label: 'Seen', description: 'Check for sent, Seen when read' },
  { id: 'minimal_dot', label: 'Pulse', description: 'Ringed accent dot when read' },
];

interface MessageTickProps {
  status?: string | null;
  tickStyle?: ChatTickStyle;
  accentColor: string;
  mutedColor: string;
  size?: number;
}

export function MessageTick({
  status,
  tickStyle,
  accentColor,
  mutedColor,
  size = 13,
}: MessageTickProps) {
  const { systemPrefs } = useThemePreference();
  const effectiveStyle: ChatTickStyle = tickStyle ?? systemPrefs.chatTickStyle ?? 'classic';

  if (status === 'blocked') {
    return <Ionicons name="ban" size={size} color="#EF4444" />;
  }

  const isRead = status === 'read';

  switch (effectiveStyle) {
    case 'accent_double':
      return (
        <Ionicons
          name={isRead ? 'checkmark-done' : 'checkmark'}
          size={size + 1}
          color={isRead ? accentColor : mutedColor}
        />
      );

    case 'emerald':
      return (
        <Ionicons
          name={isRead ? 'checkmark-done' : 'checkmark'}
          size={size + 1}
          color={isRead ? '#10B981' : mutedColor}
        />
      );

    case 'gold':
      return (
        <Ionicons
          name={isRead ? 'checkmark-done' : 'checkmark'}
          size={size + 1}
          color={isRead ? '#F59E0B' : mutedColor}
        />
      );

    case 'violet':
      return (
        <Ionicons
          name={isRead ? 'checkmark-done' : 'checkmark'}
          size={size + 1}
          color={isRead ? '#8B5CF6' : mutedColor}
        />
      );

    case 'circle_check':
      return (
        <Ionicons
          name={isRead ? 'checkmark-done-circle' : 'checkmark-circle-outline'}
          size={size + 1}
          color={isRead ? accentColor : mutedColor}
        />
      );

    case 'double_circle':
      return (
        <Ionicons
          name={isRead ? 'radio-button-on' : 'ellipse-outline'}
          size={size}
          color={isRead ? accentColor : mutedColor}
        />
      );

    case 'square_check':
      return (
        <Ionicons
          name={isRead ? 'checkbox' : 'square-outline'}
          size={size}
          color={isRead ? accentColor : mutedColor}
        />
      );

    case 'shield':
      return (
        <Ionicons
          name={isRead ? 'shield-checkmark' : 'shield-outline'}
          size={size}
          color={isRead ? accentColor : mutedColor}
        />
      );

    case 'heart':
      return (
        <Ionicons
          name={isRead ? 'heart' : 'heart-outline'}
          size={size}
          color={isRead ? '#EF4444' : mutedColor}
        />
      );

    case 'star':
      return (
        <Ionicons
          name={isRead ? 'star' : 'star-outline'}
          size={size}
          color={isRead ? '#F59E0B' : mutedColor}
        />
      );

    case 'sparkle':
      return (
        <Ionicons
          name={isRead ? 'sparkles' : 'sparkles-outline'}
          size={size}
          color={isRead ? accentColor : mutedColor}
        />
      );

    case 'bolt':
      return (
        <Ionicons
          name={isRead ? 'flash' : 'flash-outline'}
          size={size}
          color={isRead ? '#F59E0B' : mutedColor}
        />
      );

    case 'flame':
      return (
        <Ionicons
          name={isRead ? 'flame' : 'flame-outline'}
          size={size}
          color={isRead ? '#F97316' : mutedColor}
        />
      );

    case 'paper_plane':
      return (
        <Ionicons
          name={isRead ? 'paper-plane' : 'paper-plane-outline'}
          size={size - 1}
          color={isRead ? accentColor : mutedColor}
        />
      );

    case 'lock':
      return (
        <Ionicons
          name={isRead ? 'lock-closed' : 'lock-closed-outline'}
          size={size - 1}
          color={isRead ? accentColor : mutedColor}
        />
      );

    case 'ribbon':
      return (
        <Ionicons
          name={isRead ? 'ribbon' : 'ribbon-outline'}
          size={size}
          color={isRead ? accentColor : mutedColor}
        />
      );

    case 'dots':
      return (
        <View style={styles.dotsRow}>
          <View
            style={[
              styles.dot,
              { backgroundColor: isRead ? accentColor : mutedColor },
            ]}
          />
          {isRead && (
            <View
              style={[
                styles.dot,
                { backgroundColor: accentColor },
              ]}
            />
          )}
        </View>
      );

    case 'bars':
      return (
        <View style={styles.barsRow}>
          <View style={[styles.barShort, { backgroundColor: isRead ? accentColor : mutedColor }]} />
          <View style={[styles.barTall, { backgroundColor: isRead ? accentColor : mutedColor, opacity: isRead ? 1 : 0.35 }]} />
        </View>
      );

    case 'pill':
      return (
        <View
          style={[
            styles.pillWrap,
            { backgroundColor: isRead ? `${accentColor}26` : 'rgba(128,128,128,0.16)' },
          ]}
        >
          <Ionicons
            name={isRead ? 'checkmark-done' : 'checkmark'}
            size={Math.max(10, size - 2)}
            color={isRead ? accentColor : mutedColor}
          />
        </View>
      );

    case 'minimal_dot':
      return (
        <View
          style={[
            styles.pulseOuter,
            { borderColor: isRead ? accentColor : 'transparent' },
          ]}
        >
          <View
            style={[
              styles.pulseInner,
              { backgroundColor: isRead ? accentColor : mutedColor },
            ]}
          />
        </View>
      );

    case 'eye':
      return (
        <Ionicons
          name={isRead ? 'eye' : 'checkmark'}
          size={size}
          color={isRead ? accentColor : mutedColor}
        />
      );

    case 'seen_text':
      return isRead ? (
        <Text style={[styles.textStatus, { color: accentColor }]}>Seen</Text>
      ) : (
        <Ionicons name="checkmark" size={size} color={mutedColor} />
      );

    case 'text':
      return (
        <Text
          style={[
            styles.textStatus,
            { color: isRead ? accentColor : mutedColor },
          ]}
        >
          {isRead ? 'Read' : 'Sent'}
        </Text>
      );

    case 'classic':
    default:
      return (
        <Ionicons
          name={isRead ? 'checkmark-done' : 'checkmark'}
          size={size}
          color={isRead ? '#3B82F6' : mutedColor}
        />
      );
  }
}

const styles = StyleSheet.create({
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    height: 11,
  },
  barShort: {
    width: 3,
    height: 6,
    borderRadius: 1.5,
  },
  barTall: {
    width: 3,
    height: 10,
    borderRadius: 1.5,
  },
  pillWrap: {
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseOuter: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseInner: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  textStatus: {
    fontSize: 10.5,
    fontFamily: 'Inter_600SemiBold',
  },
});
