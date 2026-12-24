import React, { useState } from 'react';
import { Text } from '@/context/theme-context';
import { View, StyleSheet, Pressable, ScrollView, Switch, Platform } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

export default function AvailabilityScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  
  const [dnd, setDnd] = useState(false);
  const [activeStatus, setActiveStatus] = useState(true);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen 
        options={{
          title: 'Availability',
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
        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>STATUS</Text>
          
          <View style={styles.listContainer}>
            
            <View style={styles.listRow}>
              <View style={styles.rowLeft}>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Show Active Status</Text>
                <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>Let others see when you are online</Text>
              </View>
              <Switch 
                value={activeStatus} 
                onValueChange={(val) => { Haptics.selectionAsync(); setActiveStatus(val); }}
                trackColor={{ false: '#3E3E42', true: colors.primary }}
              />
            </View>
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />

            <View style={styles.listRow}>
              <View style={styles.rowLeft}>
                <Text style={[styles.rowLabel, { color: colors.foreground }]}>Do Not Disturb</Text>
                <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>Mute all notifications temporarily</Text>
              </View>
              <Switch 
                value={dnd} 
                onValueChange={(val) => { Haptics.selectionAsync(); setDnd(val); }}
                trackColor={{ false: '#3E3E42', true: colors.primary }}
              />
            </View>

          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingTop: 24 },
  sectionWrap: { marginBottom: 30 },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 1.2, paddingHorizontal: 12, marginBottom: 8 },
  listContainer: {},
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 16 },
  listDivider: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  rowLeft: { flex: 1, paddingRight: 16 },
  rowLabel: { fontFamily: 'Inter_500Medium', fontSize: 15, marginBottom: 4 },
  rowDesc: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18 },
});
