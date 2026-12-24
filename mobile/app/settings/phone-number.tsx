import React, { useState } from 'react';
import { Text, TextInput } from '@/context/theme-context';
import { ActivityIndicator, View, StyleSheet, Pressable, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

export default function PhoneNumberScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  
  const [phoneNumber, setPhoneNumber] = useState('+1 555 123 4567');
  const [saving, setSaving] = useState(false);

  const handleSave = () => {
    if (saving) return;
    setSaving(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(() => {
      setSaving(false);
      router.back();
    }, 250);
  };

  return (
    <KeyboardAvoidingView 
      style={[styles.container, { backgroundColor: colors.background }]} 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <Stack.Screen 
        options={{ 
          title: 'Phone Number',
          headerRight: () => (
            <Pressable 
              disabled={saving}
              onPress={handleSave} 
              style={({ pressed }) => [{ opacity: pressed || saving ? 0.7 : 1, padding: 4 }]}
            >
              {saving ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Ionicons name="checkmark" size={26} color={colors.primary} />
              )}
            </Pressable>
          ),
        }} 
      />
      
      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 20 }]} keyboardShouldPersistTaps="handled">
        <Text style={[styles.description, { color: colors.mutedForeground }]}>
          Your phone number is used to secure your account and help friends find you.
        </Text>

        <View style={styles.formGroup}>
          <Text style={[styles.label, { color: colors.mutedForeground }]}>Mobile Number</Text>
          <View style={[styles.inputContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.countryCode, { borderRightColor: colors.border }]}>
              <Text style={[styles.countryText, { color: colors.foreground }]}>US (+1)</Text>
              <Ionicons name="chevron-down" size={14} color={colors.mutedForeground} style={{ marginLeft: 4 }} />
            </View>
            <TextInput
              style={[styles.input, { color: colors.foreground }]}
              value={phoneNumber.replace('+1 ', '')}
              onChangeText={(text) => setPhoneNumber(`+1 ${text}`)}
              keyboardType="phone-pad"
              placeholderTextColor={colors.mutedForeground}
            />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 20 },
  description: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 20, marginBottom: 24 },
  formGroup: { marginBottom: 24 },
  label: { fontFamily: 'Inter_500Medium', fontSize: 13, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  inputContainer: { flexDirection: 'row', borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  countryCode: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 14, borderRightWidth: 1 },
  countryText: { fontFamily: 'Inter_500Medium', fontSize: 15 },
  input: { flex: 1, paddingHorizontal: 16, paddingVertical: 14, fontFamily: 'Inter_400Regular', fontSize: 16 },
});
