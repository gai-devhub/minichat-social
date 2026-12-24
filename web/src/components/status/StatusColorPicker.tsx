import { useEffect, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { X } from 'lucide-react';

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '').trim();
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  if ([r, g, b].some(Number.isNaN)) return { h: 214, s: 60, v: 69 };

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : (d / max) * 100;
  const v = max * 100;
  return { h, s, v };
}

function hsvToHex(h: number, s: number, v: number): string {
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const vn = Math.max(0, Math.min(100, v)) / 100;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = vn - c;

  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }

  const toHex = (n: number) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function StatusColorPicker({
  value,
  onChange,
  onClose,
}: {
  value: string;
  onChange: (hex: string) => void;
  onClose: () => void;
}) {
  const [hsv, setHsv] = useState(() => hexToHsv(value));

  useEffect(() => {
    setHsv(hexToHsv(value));
  }, [value]);

  const updateSv = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * 100;
    const v = (1 - Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))) * 100;
    const next = { ...hsv, s, v };
    setHsv(next);
    onChange(hsvToHex(next.h, next.s, next.v));
  };

  const updateHue = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const h = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * 360;
    const next = { ...hsv, h };
    setHsv(next);
    onChange(hsvToHex(next.h, next.s, next.v));
  };

  const currentHex = hsvToHex(hsv.h, hsv.s, hsv.v);

  return (
    <div className="hsv-picker" role="dialog" aria-label="Color picker">
      <div className="hsv-picker__head">
        <div className="hsv-picker__hex">
          <span className="hsv-picker__swatch" style={{ backgroundColor: currentHex }} />
          <strong>{currentHex}</strong>
        </div>
        <button type="button" className="hsv-picker__close" onClick={onClose} aria-label="Close color picker">
          <X size={15} />
        </button>
      </div>

      <div
        className="hsv-picker__panel"
        style={{ backgroundColor: `hsl(${hsv.h}, 100%, 50%)` }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          updateSv(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) updateSv(e);
        }}
      >
        <div className="hsv-picker__panel-white" />
        <div className="hsv-picker__panel-black" />
        <span
          className="hsv-picker__thumb"
          style={{
            left: `${hsv.s}%`,
            top: `${100 - hsv.v}%`,
            backgroundColor: currentHex,
          }}
        />
      </div>

      <div
        className="hsv-picker__hue"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          updateHue(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) updateHue(e);
        }}
      >
        <span
          className="hsv-picker__thumb hsv-picker__thumb--hue"
          style={{
            left: `${(hsv.h / 360) * 100}%`,
            backgroundColor: `hsl(${hsv.h}, 100%, 50%)`,
          }}
        />
      </div>
    </div>
  );
}
