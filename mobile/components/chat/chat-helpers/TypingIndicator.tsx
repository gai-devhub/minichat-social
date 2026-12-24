import React, { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import { Text } from '@/context/theme-context';

export const TypingIndicator = React.memo(function TypingIndicator({
  color,
  label = 'typing',
  fontSize = 11,
}: {
  color: string;
  label?: string;
  fontSize?: number;
}) {
  const dotOpacities = useRef([
    new Animated.Value(0.25),
    new Animated.Value(0.25),
    new Animated.Value(0.25),
  ]).current;

  useEffect(() => {
    const loops = dotOpacities.map((opacity, index) => Animated.loop(
      Animated.sequence([
        Animated.delay(index * 120),
        Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.25, duration: 260, useNativeDriver: true }),
      ]),
    ));
    loops.forEach((loop) => loop.start());
    return () => loops.forEach((loop) => loop.stop());
  }, [dotOpacities]);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }} accessibilityLabel="Typing">
      <Text style={{ color, fontFamily: 'Inter_500Medium', fontSize }}>{label}</Text>
      {dotOpacities.map((opacity, index) => (
        <Animated.View
          key={index}
          style={{ width: 3, height: 3, borderRadius: 2, marginLeft: 3, backgroundColor: color, opacity }}
        />
      ))}
    </View>
  );
});
