import React from 'react';
import { Text } from '@/context/theme-context';
import { Stack } from 'expo-router';
import { useColors } from '@/hooks/useColors';
import { View, StyleSheet } from 'react-native';
import { BackButton } from '@/components/common/BackButton';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function SettingsLayout() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 48);

  const renderHeader = React.useCallback(
    ({ options }: { options: any }) => (
      <View style={{ backgroundColor: colors.background, paddingTop: topInset, zIndex: 100 }}>
        <View style={[styles.header, colors.compactUi && { paddingVertical: 8, paddingHorizontal: 12 }]}>
          <BackButton />
          <Text style={[styles.headerTitle, { color: colors.foreground, fontFamily: colors.systemFontFamilyBold }]}>
            {options.title}
          </Text>
          {options.headerRight ? (
            <View style={{ minWidth: 38, alignItems: 'flex-end', justifyContent: 'center' }}>
              {options.headerRight({ tintColor: colors.foreground })}
            </View>
          ) : (
            <View style={{ width: 38 }} />
          )}
        </View>
      </View>
    ),
    [colors.background, colors.foreground, colors.systemFontFamilyBold, topInset]
  );

  return (
    <Stack
      screenOptions={{
        header: renderHeader,
      }}
    >
      <Stack.Screen name="appearance" options={{ title: 'Appearance' }} />
      <Stack.Screen name="chat-style" options={{ title: 'Chat Style' }} />
      <Stack.Screen name="app-icon" options={{ title: 'App Icon' }} />
      <Stack.Screen name="language" options={{ title: 'Language' }} />
      <Stack.Screen name="linked-devices" options={{ title: 'Linked Devices' }} />
      <Stack.Screen name="scan-qr" options={{ title: 'Link New Device' }} />
      <Stack.Screen name="change-password" options={{ title: 'Set / Change Password' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
      <Stack.Screen name="privacy-settings" options={{ title: 'Privacy Settings' }} />
      <Stack.Screen name="data-settings" options={{ title: 'Data and Storage' }} />
      <Stack.Screen name="chat-backup" options={{ title: 'Chat Backup' }} />
      <Stack.Screen name="story-settings" options={{ title: 'Story Settings' }} />
      <Stack.Screen name="connected-accounts" options={{ title: 'Connected Accounts' }} />
      <Stack.Screen name="active-sessions" options={{ title: 'Active Sessions' }} />
      <Stack.Screen name="two-factor" options={{ title: 'Two-Factor Authentication' }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    letterSpacing: -0.2,
  },
});
