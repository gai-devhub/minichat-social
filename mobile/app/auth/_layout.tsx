import React from 'react';
import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="welcome" />
      <Stack.Screen name="terms" />
      <Stack.Screen name="privacy" />
      <Stack.Screen name="phone-verify" />
      <Stack.Screen name="otp-verify" />
      <Stack.Screen name="restore-backup" />
      <Stack.Screen name="restoring-backup" />
      <Stack.Screen name="restore-profile" />
      <Stack.Screen name="profile-setup" />
      <Stack.Screen name="two-step-verify" />
      <Stack.Screen name="passcode-verify" />
      <Stack.Screen name="login" />
      <Stack.Screen name="forgot-password" />
      <Stack.Screen name="verify-code" />
      <Stack.Screen name="reset-password" />
      <Stack.Screen name="reset-success" />
    </Stack>
  );
}
