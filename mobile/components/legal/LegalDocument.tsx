import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '@/components/common/BackButton';
import { useColors } from '@/hooks/useColors';

export interface LegalSection {
  title: string;
  body: string;
}

export const LEGAL_LAST_UPDATED = 'December 24, 2026';

export const TERMS_SECTIONS: LegalSection[] = [
  {
    title: '1. Accepting These Terms',
    body: 'By creating an account or using MiniChat, you agree to these Terms of Service. If you do not agree, please do not use the app.',
  },
  {
    title: '2. Account & Verification',
    body: 'MiniChat verifies your identity with a 6-digit one-time code sent to your phone number or email address. You are responsible for keeping your verification codes, two-step PIN, and devices secure.',
  },
  {
    title: '3. Your Content',
    body: 'You own the messages, photos, videos, voice notes, and status stories you share. You grant MiniChat only the limited permission needed to store, deliver, and display that content to the people you choose.',
  },
  {
    title: '4. Status Stories',
    body: 'Status stories expire automatically after the duration you choose in Status Settings. Expired or deleted stories are removed from active storage.',
  },
  {
    title: '5. Chat Backups',
    body: 'You choose where your backups are stored, including iCloud Drive, Google Drive, OneDrive, or your device. If you protect backups with an end-to-end passcode or password, MiniChat cannot recover it for you.',
  },
  {
    title: '6. Acceptable Use',
    body: 'Do not use MiniChat for spam, harassment, impersonation, illegal activity, or distributing harmful software. Accounts that violate these rules may be restricted or suspended.',
  },
  {
    title: '7. Account Deletion',
    body: 'You can permanently delete your account at any time from Settings, or set it to delete automatically after a period of inactivity.',
  },
  {
    title: '8. Changes to These Terms',
    body: 'We may update these terms as MiniChat evolves. When we make important changes, we will let you know in the app before they take effect.',
  },
];

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    title: '1. Information We Collect',
    body: 'We collect the phone number or email you verify with, your name, username, profile photo, and about text, plus the messages and media you send so they can be delivered.',
  },
  {
    title: '2. How We Protect Messages',
    body: 'Messages and sensitive fields are encrypted at rest on our servers. Media is stored securely and removed when you delete it or when it expires.',
  },
  {
    title: '3. Contacts',
    body: 'If you choose to sync contacts, we use them only to help you find people you know on MiniChat. We never sell your contact list.',
  },
  {
    title: '4. Backups You Control',
    body: 'Chat backups are saved to the cloud provider you choose, such as iCloud Drive or Google Drive. End-to-end encrypted backups can only be opened with your own passcode or password.',
  },
  {
    title: '5. Privacy Controls',
    body: 'You decide who can see your phone number, last seen, profile photo, about, and status stories, and who can call you or add you to groups.',
  },
  {
    title: '6. Sharing',
    body: 'We do not sell your personal data or private conversations to advertisers. We only share information when required by law or to keep MiniChat safe.',
  },
  {
    title: '7. Your Rights',
    body: 'You can export your data, update your profile, manage active sessions, or delete your account at any time from Settings.',
  },
];

interface LegalDocumentScreenProps {
  title: string;
  intro: string;
  sections: LegalSection[];
  requireAgreement?: boolean;
  onAgree?: () => void;
  footerLink?: { label: string; onPress: () => void };
}

export function LegalDocumentScreen({
  title,
  intro,
  sections,
  requireAgreement = false,
  onAgree,
  footerLink,
}: LegalDocumentScreenProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [hasReachedBottom, setHasReachedBottom] = useState(!requireAgreement);
  const viewportHeight = useRef(0);
  const contentHeight = useRef(0);

  const markReached = () => {
    if (hasReachedBottom) return;
    setHasReachedBottom(true);
    Haptics.selectionAsync();
  };

  // If the content is short enough to fit without scrolling, unlock immediately.
  const checkFits = () => {
    if (
      viewportHeight.current > 0 &&
      contentHeight.current > 0 &&
      contentHeight.current <= viewportHeight.current + 4
    ) {
      markReached();
    }
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (hasReachedBottom) return;
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 24) {
      markReached();
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 20) }]}>
        <BackButton />
        <Text style={[styles.topBarTitle, { color: colors.foreground }]} numberOfLines={1}>
          {title}
        </Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={handleScroll}
        onLayout={(e) => {
          viewportHeight.current = e.nativeEvent.layout.height;
          checkFits();
        }}
        onContentSizeChange={(_, h) => {
          contentHeight.current = h;
          checkFits();
        }}
      >
        <Text style={[styles.updated, { color: colors.mutedForeground }]}>
          Last updated {LEGAL_LAST_UPDATED}
        </Text>
        <Text style={[styles.intro, { color: colors.foreground }]}>{intro}</Text>

        <View style={[styles.sectionList, { borderTopColor: colors.border }]}>
          {sections.map((sec, idx) => (
            <React.Fragment key={sec.title}>
              <View style={styles.sectionBlock}>
                <Text style={[styles.sectionTitle, { color: colors.foreground }]}>{sec.title}</Text>
                <Text style={[styles.sectionBody, { color: colors.mutedForeground }]}>{sec.body}</Text>
              </View>
              {idx < sections.length - 1 && (
                <View style={[styles.divider, { backgroundColor: colors.border }]} />
              )}
            </React.Fragment>
          ))}
        </View>

        {footerLink ? (
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              footerLink.onPress();
            }}
            style={styles.footerLink}
          >
            <Text style={[styles.footerLinkText, { color: colors.primary }]}>{footerLink.label}</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {requireAgreement && onAgree ? (
        <View
          style={[
            styles.bottomBar,
            {
              borderTopColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 16) + 4,
            },
          ]}
        >
          <Pressable
            onPress={() => {
              if (!hasReachedBottom) return;
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              onAgree();
            }}
            disabled={!hasReachedBottom}
            style={({ pressed }) => [
              styles.primaryBtn,
              { opacity: !hasReachedBottom ? 0.45 : pressed ? 0.86 : 1 },
            ]}
          >
            <LinearGradient
              colors={[colors.primary, '#f05a47']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.btnGradient}
            >
              <Text style={styles.primaryBtnText}>
                {hasReachedBottom ? 'Agree and continue' : 'Scroll to the end to agree'}
              </Text>
              <Ionicons
                name={hasReachedBottom ? 'arrow-forward' : 'arrow-down'}
                size={17}
                color="#FFFFFF"
              />
            </LinearGradient>
          </Pressable>
        </View>
      ) : (
        {/* Edge-to-edge bottom: ScrollView content handles safe inset */}
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  topBarTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: 'Inter_700Bold',
    fontSize: 17,
    marginHorizontal: 8,
  },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 28,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  updated: {
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    letterSpacing: 0.3,
    marginBottom: 10,
  },
  intro: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14.5,
    lineHeight: 22,
    marginBottom: 18,
  },
  sectionList: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sectionBlock: {
    paddingVertical: 16,
    gap: 6,
  },
  sectionTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
  },
  sectionBody: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
    lineHeight: 20.5,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  footerLink: {
    alignItems: 'center',
    paddingTop: 18,
  },
  footerLinkText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13.5,
  },
  bottomBar: {
    paddingHorizontal: 22,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  primaryBtn: {
    height: 50,
    borderRadius: 14,
    overflow: 'hidden',
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  btnGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: '#FFFFFF',
  },
});
