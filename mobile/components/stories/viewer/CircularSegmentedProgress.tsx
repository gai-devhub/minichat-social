import { Text } from '@/context/theme-context';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { storyViewerStyles as styles } from './storyViewerStyles';

export interface CircularSegmentedProgressProps {
  total: number;
  activeIndex: number;
  progress: number;
  size?: number;
}

// Circular Segmented Progress Indicator loading clockwise from North (12 o'clock)
export function CircularSegmentedProgress({
  total,
  activeIndex,
  progress,
  size = 28,
}: CircularSegmentedProgressProps) {
  const strokeWidth = 2.2;
  const radius = (size - strokeWidth * 2) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;

  if (total <= 1) {
    const strokeDashoffset = circumference * (1 - progress);
    return (
      <View style={[styles.circularProgressWrap, { width: size, height: size }]}>
        <Svg width={size} height={size}>
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke="rgba(255,255,255,0.25)"
            strokeWidth={strokeWidth}
            fill="transparent"
          />
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke="#FFF"
            strokeWidth={strokeWidth}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="transparent"
            transform={`rotate(-90 ${center} ${center})`}
          />
        </Svg>
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <View style={styles.circleCenterTextWrap}>
            <Text style={styles.circleCenterText}>1</Text>
          </View>
        </View>
      </View>
    );
  }

  // Multi-segment circular progress
  const gapAngle = Math.PI * 2 * 0.045; // subtle spacing between dashes
  const segAngle = (Math.PI * 2 - gapAngle * total) / total;

  return (
    <View style={[styles.circularProgressWrap, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        {Array.from({ length: total }).map((_, idx) => {
          // North is -PI / 2 (12 o'clock)
          const startAngle = -Math.PI / 2 + idx * (segAngle + gapAngle);
          const endAngle = startAngle + segAngle;

          const startX = center + radius * Math.cos(startAngle);
          const startY = center + radius * Math.sin(startAngle);
          const endX = center + radius * Math.cos(endAngle);
          const endY = center + radius * Math.sin(endAngle);
          const largeArcFlag = segAngle > Math.PI ? 1 : 0;
          const pathData = `M ${startX} ${startY} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${endX} ${endY}`;

          let fillFraction = 0;
          if (idx < activeIndex) fillFraction = 1;
          else if (idx === activeIndex) fillFraction = progress;

          const arcLength = radius * segAngle;
          const dashOffset = arcLength * (1 - fillFraction);

          return (
            <G key={idx}>
              {/* Background segment track */}
              <Path
                d={pathData}
                stroke="rgba(255,255,255,0.25)"
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                fill="transparent"
              />
              {/* Active fill segment */}
              {fillFraction > 0 && (
                <Path
                  d={pathData}
                  stroke="#FFF"
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${arcLength} ${arcLength}`}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="round"
                  fill="transparent"
                />
              )}
            </G>
          );
        })}
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={styles.circleCenterTextWrap}>
          <Text style={styles.circleCenterText}>
            {activeIndex + 1}/{total}
          </Text>
        </View>
      </View>
    </View>
  );
}

