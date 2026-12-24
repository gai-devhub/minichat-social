import { Redirect } from 'expo-router';
import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useAuth } from '@/context/auth-context';
import { usePasscode } from '@/context/passcode-context';
import { useColors } from '@/hooks/useColors';

export default function IndexGateway() {
  const { isAuthenticated, isLoading } = useAuth();
  const { isPasscodeSet, isUnlocked, isLoadingPasscode } = usePasscode();
  const colors = useColors();

  if (isLoading || isLoadingPasscode) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!isAuthenticated) {
    return <Redirect href="/auth/welcome" />;
  }

  if (isPasscodeSet && !isUnlocked) {
    return <Redirect href="/auth/passcode-verify" />;
  }

  return <Redirect href="/(tabs)/messages" />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});