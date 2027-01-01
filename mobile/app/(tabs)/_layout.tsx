import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useChat } from '@/context/chat-context';
import { useAuth } from '@/context/auth-context';
import { useTranslation } from '@/i18n/translations';

export default function SocialTabLayout() {
  const colors = useColors();
  const { isAuthenticated, isLoading } = useAuth();
  const { conversations } = useChat();
  const { t } = useTranslation();

  const canvasBackground = colors.scheme === 'light' ? '#E6E1D7' : '#0D161C';

  if (isLoading) {
    return (
      <View style={[styles.rootWrapper, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!isAuthenticated) {
    return <Redirect href="/auth/welcome" />;
  }

  const totalUnread = conversations.reduce(
    (acc, c) =>
      acc + (c.isBlocked ? 0 : c.messages.filter((m) => m.sender === 'them' && m.status !== 'read').length),
    0,
  );

  return (
    <View style={[styles.rootWrapper, { backgroundColor: canvasBackground }]}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.mutedForeground,
          tabBarStyle: [
            styles.tabBarStyle,
            colors.compactUi && { paddingTop: 2, height: 74 },
            { backgroundColor: canvasBackground },
          ],
          tabBarLabelStyle: [
            styles.tabBarLabelStyle,
            colors.compactUi && { fontSize: 10 },
            { fontFamily: colors.systemFontFamilyBold },
          ],
          tabBarItemStyle: [
            styles.tabBarItemStyle,
            colors.compactUi && { paddingVertical: 2 },
          ],
          sceneStyle: [
            styles.curvedSceneContainer,
            { backgroundColor: colors.background },
          ],
        }}
      >
        <Tabs.Screen
          name="messages"
          options={{
            title: t('tabs.chats'),
            tabBarBadge: totalUnread > 0 ? totalUnread : undefined,
            tabBarBadgeStyle: {
              backgroundColor: colors.primary,
              fontSize: 10,
              fontFamily: 'Inter_700Bold',
              color: '#FFFFFF',
              minWidth: 17,
              height: 17,
              borderRadius: 8.5,
              lineHeight: 14,
              top: 2,
            },
            tabBarIcon: ({ color, size, focused }) => (
              <Ionicons
                name={focused ? 'chatbubble-ellipses' : 'chatbubble-ellipses-outline'}
                color={typeof color === 'string' ? color : undefined}
                size={size}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="stories"
          options={{
            title: t('tabs.stories'),
            tabBarIcon: ({ color, size, focused }) => (
              <Ionicons
                name={focused ? 'radio' : 'radio-outline'}
                color={typeof color === 'string' ? color : undefined}
                size={size + 1}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="channels"
          options={{
            title: t('tabs.channels'),
            tabBarIcon: ({ color, size, focused }) => (
              <Ionicons
                name={focused ? 'megaphone' : 'megaphone-outline'}
                color={typeof color === 'string' ? color : undefined}
                size={size}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="contacts"
          options={{
            title: t('tabs.contacts'),
            tabBarIcon: ({ color, size, focused }) => (
              <Ionicons
                name={focused ? 'people' : 'people-outline'}
                color={typeof color === 'string' ? color : undefined}
                size={size + 1}
              />
            ),
          }}
        />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  rootWrapper: {
    flex: 1,
  },
  tabBarStyle: {
    borderTopWidth: 0,
    elevation: 0,
    shadowOpacity: 0,
    height: 82,
    paddingTop: 6,
  },
  tabBarLabelStyle: {
    fontSize: 11,
  },
  tabBarItemStyle: {
    paddingVertical: 4,
  },
  curvedSceneContainer: {
    flex: 1,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: 'hidden',
  },
});
