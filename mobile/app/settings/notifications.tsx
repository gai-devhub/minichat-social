import React, { useState } from 'react';
import { Text } from '@/context/theme-context';
import { View, StyleSheet, Pressable, ScrollView, Switch } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

export default function NotificationsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  
  const [privateChats, setPrivateChats] = useState(true);
  const [groups, setGroups] = useState(true);
  const [channels, setChannels] = useState(false);
  const [inAppSounds, setInAppSounds] = useState(true);
  const [inAppVibrate, setInAppVibrate] = useState(true);
  const [inAppPreview, setInAppPreview] = useState(true);
  const [contactJoined, setContactJoined] = useState(true);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: 'Notifications and Sounds' }} />
      
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}>
        
        {/* Message Notifications */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>MESSAGE NOTIFICATIONS</Text>
          <View style={styles.listContainer}>
            <RowToggle label="Private Chats" value={privateChats} onValueChange={setPrivateChats} colors={colors} />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowToggle label="Groups" value={groups} onValueChange={setGroups} colors={colors} />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowToggle label="Channels" value={channels} onValueChange={setChannels} colors={colors} />
          </View>
        </View>

        {/* In-App Notifications */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>IN-APP NOTIFICATIONS</Text>
          <View style={styles.listContainer}>
            <RowToggle label="In-App Sounds" value={inAppSounds} onValueChange={setInAppSounds} colors={colors} />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowToggle label="In-App Vibrate" value={inAppVibrate} onValueChange={setInAppVibrate} colors={colors} />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowToggle label="In-App Preview" value={inAppPreview} onValueChange={setInAppPreview} colors={colors} />
          </View>
        </View>

        {/* Calls */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>CALLS</Text>
          <View style={styles.listContainer}>
            <RowLink label="Vibrate" value="Default" colors={colors} />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowLink label="Ringtone" value="Default" colors={colors} />
          </View>
        </View>

        {/* Badge Counter */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>BADGE COUNTER</Text>
          <View style={styles.listContainer}>
            <RowToggle label="Include Muted Chats" value={false} onValueChange={() => {}} colors={colors} />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowToggle label="Count Unread Messages" value={true} onValueChange={() => {}} colors={colors} />
          </View>
        </View>

        {/* Events */}
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>EVENTS</Text>
          <View style={styles.listContainer}>
            <RowToggle label="Contact Joined" value={contactJoined} onValueChange={setContactJoined} colors={colors} />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowToggle label="Pinned Messages" value={true} onValueChange={() => {}} colors={colors} />
          </View>
        </View>
        
        {/* Reset */}
        <View style={styles.sectionWrap}>
          <View style={styles.listContainer}>
            <RowLink label="Reset All Notifications" colors={colors} isDestructive />
          </View>
          <Text style={[styles.helperText, { color: colors.mutedForeground }]}>
            Undo all custom notification settings for all your contacts, groups and channels.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

function RowToggle({ label, value, onValueChange, colors }: { label: string, value: boolean, onValueChange: (v: boolean) => void, colors: any }) {
  return (
    <View style={styles.listRow}>
      <Text style={[styles.rowLabel, { color: colors.foreground }]}>{label}</Text>
      <Switch 
        value={value} 
        onValueChange={(val) => { Haptics.selectionAsync(); onValueChange(val); }}
        trackColor={{ false: '#3E3E42', true: colors.primary }}
      />
    </View>
  );
}

function RowLink({ label, value, colors, isDestructive }: { label: string, value?: string, colors: any, isDestructive?: boolean }) {
  return (
    <Pressable style={styles.listRow} onPress={() => Haptics.selectionAsync()}>
      <Text style={[styles.rowLabel, { color: isDestructive ? '#EF4444' : colors.foreground }]}>{label}</Text>
      <View style={styles.rowRight}>
        {value && <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>{value}</Text>}
        {!isDestructive && <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} style={{ marginLeft: 6, opacity: 0.5 }} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingTop: 24 },
  sectionWrap: { marginBottom: 36 },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 1.2, paddingHorizontal: 12, marginBottom: 12 },
  listContainer: {},
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 12 },
  listDivider: { height: StyleSheet.hairlineWidth, marginLeft: 12 },
  rowLabel: { fontFamily: 'Inter_500Medium', fontSize: 15 },
  rowRight: { flexDirection: 'row', alignItems: 'center' },
  rowDesc: { fontFamily: 'Inter_400Regular', fontSize: 14 },
  helperText: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18, marginTop: 8, paddingHorizontal: 12 },
});
