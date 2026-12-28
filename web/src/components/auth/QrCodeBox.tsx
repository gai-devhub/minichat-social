/** @jsxImportSource react */
import React, { useMemo } from 'react';
import QRCode from 'qrcode';

interface QrCodeBoxProps {
  value: string;
  size?: number;
}

function isInFinder(r: number, c: number, n: number): boolean {
  const inTopLeft = r < 7 && c < 7;
  const inTopRight = r < 7 && c >= n - 7;
  const inBottomLeft = r >= n - 7 && c < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

function isInCenterCutout(r: number, c: number, n: number, cutoutCells: number): boolean {
  const center = (n - 1) / 2;
  const dr = Math.abs(r - center);
  const dc = Math.abs(c - center);
  return Math.max(dr, dc) < cutoutCells;
}

export function QrCodeBox({ value, size = 204 }: QrCodeBoxProps) {
  const matrix = useMemo(() => {
    if (!value) return undefined;
    try {
      const qr = QRCode.create(value, { errorCorrectionLevel: 'H' });
      return qr.modules;
    } catch {
      return undefined;
    }
  }, [value]);

  const svgContent = useMemo(() => {
    if (!matrix) return undefined;
    const n = matrix.size;
    const data = matrix.data;
    const isDark = (r: number, c: number) =>
      r >= 0 && c >= 0 && r < n && c < n && Boolean(data[r * n + c]);

    const cutoutRadiusCells = n * 0.132;
    const moduleColor = 'var(--fg)';
    const elements: React.ReactNode[] = [];

    // Render 3 rounded finder patterns
    const finders: [number, number][] = [
      [0, 0],
      [0, n - 7],
      [n - 7, 0],
    ];
    finders.forEach(([fr, fc], idx) => {
      elements.push(
        <g key={`finder-${idx}`}>
          <rect
            x={fc + 0.5}
            y={fr + 0.5}
            width={6}
            height={6}
            rx={1.85}
            ry={1.85}
            fill="none"
            stroke={moduleColor}
            strokeWidth={1}
          />
          <rect
            x={fc + 2}
            y={fr + 2}
            width={3}
            height={3}
            rx={0.95}
            ry={0.95}
            fill={moduleColor}
          />
        </g>,
      );
    });

    // Render smooth rounded & connected data modules
    const dotRadius = 0.43;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!isDark(r, c)) continue;
        if (isInFinder(r, c, n)) continue;
        if (isInCenterCutout(r, c, n, cutoutRadiusCells)) continue;

        const right =
          isDark(r, c + 1) &&
          !isInFinder(r, c + 1, n) &&
          !isInCenterCutout(r, c + 1, n, cutoutRadiusCells);
        const bottom =
          isDark(r + 1, c) &&
          !isInFinder(r + 1, c, n) &&
          !isInCenterCutout(r + 1, c, n, cutoutRadiusCells);

        // Circle for every dark module
        elements.push(
          <circle
            key={`d-${r}-${c}`}
            cx={c + 0.5}
            cy={r + 0.5}
            r={dotRadius}
            fill={moduleColor}
          />,
        );

        // Smooth horizontal bridge to right neighbor
        if (right) {
          elements.push(
            <rect
              key={`h-${r}-${c}`}
              x={c + 0.5}
              y={r + 0.5 - dotRadius}
              width={1}
              height={dotRadius * 2}
              fill={moduleColor}
            />,
          );
        }

        // Smooth vertical bridge to bottom neighbor
        if (bottom) {
          elements.push(
            <rect
              key={`v-${r}-${c}`}
              x={c + 0.5 - dotRadius}
              y={r + 0.5}
              width={dotRadius * 2}
              height={1}
              fill={moduleColor}
            />,
          );
        }
      }
    }

    return { n, elements };
  }, [matrix]);

  const logoSize = Math.round(size * 0.24);

  return (
    <div
      style={{
        width: size,
        maxWidth: '100%',
        aspectRatio: '1 / 1',
        background: 'transparent',
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {svgContent ? (
        <>
          <svg
            viewBox={`-0.5 -0.5 ${svgContent.n + 1} ${svgContent.n + 1}`}
            style={{ width: '100%', height: '100%', display: 'block' }}
          >
            {svgContent.elements}
          </svg>
          <img
            src="./images/icon-192.png"
            alt="MiniChat"
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width: logoSize,
              height: logoSize,
              borderRadius: 11,
              objectFit: 'cover',
            }}
          />
        </>
      ) : (
        <div style={{ fontSize: 12, color: '#64748b' }}>Generating QR...</div>
      )}
    </div>
  );
}
