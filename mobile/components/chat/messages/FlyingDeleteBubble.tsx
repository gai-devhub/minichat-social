import React, { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { Text } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';

export interface FlyingDeleteGhost {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
  dx: number;
  dy: number;
  mine: boolean;
  label: string;
  delay: number;
}

export function FlyingDeleteBubble({
  ghost,
  accentColor,
}: {
  ghost: FlyingDeleteGhost;
  accentColor: string;
}) {
  const colors = useColors();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 580,
      delay: ghost.delay,
      easing: Easing.bezier(0.22, 0.06, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [ghost.delay, progress]);

  const translateX = progress.interpolate({
    inputRange: [0, 0.2, 0.58, 1],
    outputRange: [0, ghost.dx * 0.16, ghost.dx * 0.64, ghost.dx],
  });
  const translateY = progress.interpolate({
    inputRange: [0, 0.2, 0.58, 1],
    outputRange: [0, ghost.dy * 0.14 - 14, ghost.dy * 0.66, ghost.dy],
  });
  const scale = progress.interpolate({
    inputRange: [0, 0.2, 0.56, 0.88, 1],
    outputRange: [1, 0.96, 0.52, 0.16, 0.05],
  });
  const rotate = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['0deg', '10deg', '22deg'],
  });
  const opacity = progress.interpolate({
    inputRange: [0, 0.86, 1],
    outputRange: [1, 0.96, 0],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: ghost.left,
        top: ghost.top,
        width: ghost.width,
        minHeight: ghost.height,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 16,
        backgroundColor: ghost.mine ? `${accentColor}26` : colors.card,
        borderColor: ghost.mine ? `${accentColor}66` : colors.border,
        justifyContent: 'center',
        alignItems: ghost.mine ? 'flex-end' : 'flex-start',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 16,
        elevation: 10,
        opacity,
        transform: [{ translateX }, { translateY }, { scale }, { rotate }],
      }}
    >
      <Text
        numberOfLines={2}
        style={{
          color: colors.foreground,
          fontSize: 14,
          lineHeight: 19,
          textAlign: ghost.mine ? 'right' : 'left',
        }}
      >
        {ghost.label}
      </Text>
    </Animated.View>
  );
}
