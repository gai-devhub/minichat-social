import React from 'react';
import { Stack } from 'expo-router';

export default function HubLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="profile" />
      <Stack.Screen name="breaks" />
      <Stack.Screen name="settings" />
      <Stack.Screen name="management" />
    </Stack>
  );
}
