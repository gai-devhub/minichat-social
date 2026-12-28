import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, View } from 'react-native';

import { type SocialLinkEntry } from '@/context/auth-context';
import { useColors } from '@/hooks/useColors';
import { getSocialPlatformMeta } from '@/utils/socialLinks';
import { profileStyles as styles } from './profileStyles';

interface ProfileBioAndSocialsProps {
  bio: string;
  socialLinks: SocialLinkEntry[];
  contactsCount: number;
  groupsCount: number;
  channelsCount: number;
  messagesSentCount: number;
  onOpenSocialUrl: (url: string) => void;
  onOpenEdit: () => void;
}

export function ProfileBioAndSocials({
  bio,
  socialLinks,
  contactsCount,
  groupsCount,
  channelsCount,
  messagesSentCount,
  onOpenSocialUrl,
  onOpenEdit,
}: ProfileBioAndSocialsProps) {
  const colors = useColors();
  const isDark = colors.scheme === 'dark';

  return (
    <>
      <View style={[styles.bioSection, { borderTopColor: colors.border }]}>
        <Text style={[styles.bioLabel, { color: colors.primary }]}>BIO</Text>
        <Text style={[styles.bioText, { color: bio ? colors.foreground : colors.mutedForeground }]}>
          {bio || 'Hey there! I am using MiniChat.'}
        </Text>
      </View>

      {/* 3. Social Accounts Icon Strip (Icons Only, Borderless) */}
      <View style={[styles.socialsSection, { borderTopColor: colors.border }]}>
        <View style={styles.socialsRow}>
          {socialLinks.map((item, idx) => {
            const meta = getSocialPlatformMeta(item.platform, item.url);
            const iconColor =
              isDark && (meta.color === '#111827' || meta.color === '#24292F')
                ? '#F8FAFC'
                : meta.color;
            return (
              <Pressable
                key={`${item.platform}-${idx}`}
                onPress={() => onOpenSocialUrl(item.url)}
                accessibilityLabel={meta.label}
                style={({ pressed }) => [
                  styles.socialIconBtn,
                  {
                    backgroundColor: `${iconColor}16`,
                    opacity: pressed ? 0.7 : 1,
                    transform: [{ scale: pressed ? 0.94 : 1 }],
                  },
                ]}
              >
                <Ionicons name={meta.icon} size={20} color={iconColor} />
              </Pressable>
            );
          })}

          <Pressable
            onPress={onOpenEdit}
            style={({ pressed }) => [styles.socialAddInline, { opacity: pressed ? 0.7 : 1 }]}
            hitSlop={6}
          >
            <Ionicons name="add-circle-outline" size={18} color={colors.primary} />
            {socialLinks.length === 0 && (
              <Text style={[styles.socialAddText, { color: colors.primary }]}>
                Add social accounts
              </Text>
            )}
          </Pressable>
        </View>
      </View>

      {/* 4. Flat Flex Stats Strip */}
      <View
        style={[
          styles.statsStrip,
          { borderTopColor: colors.border, borderBottomColor: colors.border },
        ]}
      >
        <View style={styles.statCell}>
          <Text style={[styles.statNumber, { color: colors.foreground }]}>
            {contactsCount}
          </Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Contacts</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.statCell}>
          <Text style={[styles.statNumber, { color: colors.foreground }]}>
            {groupsCount}
          </Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Groups</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.statCell}>
          <Text style={[styles.statNumber, { color: colors.foreground }]}>
            {channelsCount}
          </Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Channels</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
        <View style={styles.statCell}>
          <Text style={[styles.statNumber, { color: colors.foreground }]}>
            {messagesSentCount}
          </Text>
          <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Messages</Text>
        </View>
      </View>
    </>
  );
}
