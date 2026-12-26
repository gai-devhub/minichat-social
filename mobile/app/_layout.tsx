import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { APP_FONTS_MAP } from '@/hooks/useFonts';
import { AuthProvider } from '@/context/auth-context';
import { PasscodeProvider } from '@/context/passcode-context';
import { ChatProvider } from '@/context/chat-context';
import { CallProvider } from '@/context/call-context';
import { ThemeProvider } from '@/context/theme-context';
import { GlobalCallManager } from '@/components/call';
import { GlobalDoodleBackground } from '@/components/common/ChatDoodleBackground';
import { SeasonalAmbientOverlay } from '@/components/common/SeasonalDecor';

const queryClient = new QueryClient();

function RootLayoutNav() {
  return (
    <Stack screenOptions={{ headerShown: false, headerBackTitle: 'Back' }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="auth" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="ai-chat" options={{ headerShown: false }} />
      <Stack.Screen name="calls" options={{ headerShown: false }} />
      <Stack.Screen name="notifications" options={{ headerShown: false }} />
      <Stack.Screen name="manage-stories" options={{ headerShown: false }} />
      <Stack.Screen name="account" options={{ headerShown: false }} />
      <Stack.Screen name="settings" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  useFonts(APP_FONTS_MAP);

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const styleId = 'global-no-outline-styles';
      if (!document.getElementById(styleId)) {
        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = `
          *, *::before, *::after {
            -webkit-tap-highlight-color: transparent !important;
          }
          input, textarea, select, button, [tabindex], [contenteditable="true"] {
            outline: none !important;
            outline-style: none !important;
            outline-width: 0 !important;
            outline-color: transparent !important;
            box-shadow: none !important;
          }
          input:focus, textarea:focus, select:focus, button:focus, [tabindex]:focus, [contenteditable="true"]:focus {
            outline: none !important;
            outline-style: none !important;
            outline-width: 0 !important;
            outline-color: transparent !important;
            box-shadow: none !important;
          }
        `;
        document.head.appendChild(style);
      }
    }
  }, []);

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <GestureHandlerRootView>
            <KeyboardProvider>
              <ThemeProvider>
                <AuthProvider>
                  <PasscodeProvider>
                    <ChatProvider>
                      <CallProvider>
                        <RootLayoutNav />
                        <GlobalDoodleBackground />
                        <SeasonalAmbientOverlay />
                        <GlobalCallManager />
                      </CallProvider>
                    </ChatProvider>
                  </PasscodeProvider>
                </AuthProvider>
              </ThemeProvider>
            </KeyboardProvider>
          </GestureHandlerRootView>
        </QueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
