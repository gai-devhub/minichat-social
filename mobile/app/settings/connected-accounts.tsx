import React from 'react';
import { Text } from '@/context/theme-context';
import { View, StyleSheet, Pressable, ScrollView, Platform } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

export default function ConnectedAccountsScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen 
        options={{
          title: 'Connected Accounts',
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.foreground,
          headerShadowVisible: false,
          headerLeft: () => (
            <Pressable onPress={() => router.back()} style={{ marginLeft: Platform.OS === 'ios' ? -8 : 0, padding: 8 }}>
              <Ionicons name="chevron-back" size={24} color={colors.foreground} />
            </Pressable>
          ),
        }} 
      />
      
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 20 }]}>
        <Text style={[styles.description, { color: colors.mutedForeground }]}>
          Manage the social and third-party accounts connected to your profile.
        </Text>

        <View style={styles.listContainer}>
          <View style={styles.listRow}>
            <View style={styles.rowLeft}>
              <Ionicons name="logo-google" size={22} color={colors.foreground} style={{ marginRight: 12 }} />
              <View>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Google</Text>
                <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>gai.mensah@example.com</Text>
              </View>
            </View>
            <Pressable style={styles.disconnectBtn} onPress={() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)}>
              <Text style={[styles.disconnectText, { color: colors.primary }]}>Disconnect</Text>
            </Pressable>
          </View>
          <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

          <View style={styles.listRow}>
            <View style={styles.rowLeft}>
              <Ionicons name="logo-apple" size={22} color={colors.foreground} style={{ marginRight: 12 }} />
              <View>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Apple</Text>
                <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>Not connected</Text>
              </View>
            </View>
            <Pressable style={styles.disconnectBtn} onPress={() => Haptics.selectionAsync()}>
              <Text style={[styles.disconnectText, { color: colors.primary }]}>Connect</Text>
            </Pressable>
          </View>
          <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

          <View style={styles.listRow}>
            <View style={styles.rowLeft}>
              <Ionicons name="logo-linkedin" size={22} color={colors.foreground} style={{ marginRight: 12 }} />
              <View>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>LinkedIn</Text>
                <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>Not connected</Text>
              </View>
            </View>
            <Pressable style={styles.disconnectBtn} onPress={() => Haptics.selectionAsync()}>
              <Text style={[styles.disconnectText, { color: colors.primary }]}>Connect</Text>
            </Pressable>
          </View>
          <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

          <View style={styles.listRow}>
            <View style={styles.rowLeft}>
              <Ionicons name="logo-github" size={22} color={colors.foreground} style={{ marginRight: 12 }} />
              <View>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>GitHub</Text>
                <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>Not connected</Text>
              </View>
            </View>
            <Pressable style={styles.disconnectBtn} onPress={() => Haptics.selectionAsync()}>
              <Text style={[styles.disconnectText, { color: colors.primary }]}>Connect</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingTop: 24 },
  description: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20, marginBottom: 24 },
  listContainer: {},
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 16, paddingHorizontal: 16 },
  listDivider: { height: StyleSheet.hairlineWidth, marginLeft: 16 + 34 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  rowLabel: { fontFamily: 'Inter_500Medium', fontSize: 15, marginBottom: 2 },
  rowDesc: { fontFamily: 'Inter_400Regular', fontSize: 13 },
  disconnectBtn: { paddingVertical: 6, paddingHorizontal: 12 },
  disconnectText: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  connectBtn: { paddingVertical: 6, paddingHorizontal: 16, borderRadius: 12 },
  connectText: { fontFamily: 'Inter_600SemiBold', fontSize: 14, color: '#fff' },
});
