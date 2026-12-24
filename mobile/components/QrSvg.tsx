import React, { useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import QRCode from 'qrcode';
import Svg, { Circle, Rect } from 'react-native-svg';

function isInFinder(r: number, c: number, n: number): boolean {
  return (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
}

function isInCenterCutout(r: number, c: number, n: number, cutoutCells: number): boolean {
  const center = (n - 1) / 2;
  return Math.max(Math.abs(r - center), Math.abs(c - center)) < cutoutCells;
}

/**
 * Renders a smooth connected SVG QR code with rounded finder patterns and centered MiniChat icon.
 */
export function QrSvg({
  value,
  size = 204,
  color = '#FFFFFF',
}: {
  value: string;
  size?: number;
  color?: string;
}) {
  const modules = useMemo(() => {
    if (!value) return null;
    try {
      return QRCode.create(value, { errorCorrectionLevel: 'H' }).modules;
    } catch {
      return null;
    }
  }, [value]);

  if (!modules) return null;
  const n = modules.size;
  const data = modules.data;
  const isDark = (r: number, c: number) =>
    r >= 0 && c >= 0 && r < n && c < n && Boolean(data[r * n + c]);

  const cutoutRadiusCells = n * 0.132;
  const finders: [number, number][] = [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ];

  const cells: React.ReactNode[] = [];
  finders.forEach(([fr, fc], idx) => {
    cells.push(
      <React.Fragment key={`finder-${idx}`}>
        <Rect
          x={fc + 0.5}
          y={fr + 0.5}
          width={6}
          height={6}
          rx={1.85}
          ry={1.85}
          fill="none"
          stroke={color}
          strokeWidth={1}
        />
        <Rect
          x={fc + 2}
          y={fr + 2}
          width={3}
          height={3}
          rx={0.95}
          ry={0.95}
          fill={color}
        />
      </React.Fragment>,
    );
  });

  const dotRadius = 0.48;
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (!isDark(r, c)) continue;
      if (isInFinder(r, c, n) || isInCenterCutout(r, c, n, cutoutRadiusCells)) continue;

      const right =
        isDark(r, c + 1) &&
        !isInFinder(r, c + 1, n) &&
        !isInCenterCutout(r, c + 1, n, cutoutRadiusCells);
      const bottom =
        isDark(r + 1, c) &&
        !isInFinder(r + 1, c, n) &&
        !isInCenterCutout(r + 1, c, n, cutoutRadiusCells);
      const bottomRight =
        right &&
        bottom &&
        isDark(r + 1, c + 1) &&
        !isInFinder(r + 1, c + 1, n) &&
        !isInCenterCutout(r + 1, c + 1, n, cutoutRadiusCells);

      cells.push(
        <Circle
          key={`d-${r}-${c}`}
          cx={c + 0.5}
          cy={r + 0.5}
          r={dotRadius}
          fill={color}
        />,
      );

      if (right) {
        cells.push(
          <Rect
            key={`h-${r}-${c}`}
            x={c + 0.5}
            y={r + 0.5 - dotRadius}
            width={1}
            height={dotRadius * 2}
            fill={color}
          />,
        );
      }

      if (bottom) {
        cells.push(
          <Rect
            key={`v-${r}-${c}`}
            x={c + 0.5 - dotRadius}
            y={r + 0.5}
            width={dotRadius * 2}
            height={1}
            fill={color}
          />,
        );
      }

      if (bottomRight) {
        cells.push(
          <Rect
            key={`br-${r}-${c}`}
            x={c + 0.5}
            y={r + 0.5}
            width={1}
            height={1}
            fill={color}
          />,
        );
      }
    }
  }

  const logoSize = Math.round(size * 0.24);

  return (
    <View style={[styles.qrWrap, { width: size, height: size }]}>
      <View style={styles.qrInner}>
        <Svg width={size} height={size} viewBox={`-0.5 -0.5 ${n + 1} ${n + 1}`}>
          {cells}
        </Svg>
        <Image
          source={require('@/assets/images/icon.png')}
          style={[styles.qrLogoImg, { width: logoSize, height: logoSize }]}
          resizeMode="cover"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  qrWrap: { backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  qrInner: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  qrLogoImg: { position: 'absolute', borderRadius: 11 },
});
