import { useEffect, useMemo, useRef } from 'react';
import QRCode from 'qrcode';
import { Palette } from 'lucide-react';
import type { Language } from '../types.ts';

export type QrModuleShape = 'classic' | 'rounded' | 'dots' | 'diamond' | 'pillars';
export type QrEyeShape = 'square' | 'rounded' | 'circle';
export type QrCenterLogo = 'none' | 'brand' | 'pdf';

export interface QrDesignConfig {
  shape: QrModuleShape;
  eye: QrEyeShape;
  paletteId: string;
  centerLogo: QrCenterLogo;
}

export interface QrPalette {
  id: string;
  label: string;
  fgStart: string;
  fgEnd: string;
  eyeColor: string;
  bg: string;
}

export const QR_PALETTES: QrPalette[] = [
  {
    id: 'obsidian',
    label: 'Obsidian',
    fgStart: '#0F172A',
    fgEnd: '#0F172A',
    eyeColor: '#0F172A',
    bg: '#FFFFFF',
  },
  {
    id: 'cobalt',
    label: 'Cobalt',
    fgStart: '#1D4ED8',
    fgEnd: '#1D4ED8',
    eyeColor: '#1E3A8A',
    bg: '#FFFFFF',
  },
  {
    id: 'indigo-flow',
    label: 'Ocean',
    fgStart: '#0F172A',
    fgEnd: '#1D4ED8',
    eyeColor: '#1D4ED8',
    bg: '#FFFFFF',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    fgStart: '#065F46',
    fgEnd: '#059669',
    eyeColor: '#064E3B',
    bg: '#FFFFFF',
  },
  {
    id: 'sunset',
    label: 'Amber',
    fgStart: '#9A3412',
    fgEnd: '#DC2626',
    eyeColor: '#7C2D12',
    bg: '#FFFFFF',
  },
  {
    id: 'teal-cobalt',
    label: 'Teal',
    fgStart: '#0F766E',
    fgEnd: '#1D4ED8',
    eyeColor: '#115E59',
    bg: '#FFFFFF',
  },
];

export const DEFAULT_QR_DESIGN: QrDesignConfig = {
  shape: 'rounded',
  eye: 'rounded',
  paletteId: 'cobalt',
  centerLogo: 'none',
};

function isInFinderZone(row: number, col: number, count: number): boolean {
  const tl = row < 7 && col < 7;
  const tr = row < 7 && col >= count - 7;
  const bl = row >= count - 7 && col < 7;
  return tl || tr || bl;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawFinderEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cellSize: number,
  eyeShape: QrEyeShape,
  color: string,
  bg: string,
) {
  const outer = cellSize * 7;
  const innerCut = cellSize * 5;
  const dot = cellSize * 3;
  const outerRadius = eyeShape === 'circle' ? outer / 2 : eyeShape === 'rounded' ? cellSize * 1.65 : 0;
  const cutRadius = eyeShape === 'circle' ? innerCut / 2 : eyeShape === 'rounded' ? cellSize * 1.15 : 0;
  const dotRadius = eyeShape === 'circle' ? dot / 2 : eyeShape === 'rounded' ? cellSize * 0.75 : 0;

  ctx.fillStyle = color;
  drawRoundedRect(ctx, x, y, outer, outer, outerRadius);
  ctx.fill();

  ctx.fillStyle = bg;
  drawRoundedRect(ctx, x + cellSize, y + cellSize, innerCut, innerCut, cutRadius);
  ctx.fill();

  ctx.fillStyle = color;
  drawRoundedRect(ctx, x + cellSize * 2, y + cellSize * 2, dot, dot, dotRadius);
  ctx.fill();
}

export function renderStyledQrToCanvas(
  canvas: HTMLCanvasElement,
  value: string,
  design: QrDesignConfig,
  pixelSize = 560,
): boolean {
  if (!value) return false;
  const palette = QR_PALETTES.find((p) => p.id === design.paletteId) || QR_PALETTES[0];

  let qr: ReturnType<typeof QRCode.create>;
  try {
    qr = QRCode.create(value, { errorCorrectionLevel: 'H' });
  } catch {
    return false;
  }

  const count = qr.modules.size;
  const data = qr.modules.data;
  const quietModules = 3;
  const totalModules = count + quietModules * 2;
  const cellSize = pixelSize / totalModules;
  const origin = quietModules * cellSize;

  canvas.width = pixelSize;
  canvas.height = pixelSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Clean crisp background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, pixelSize, pixelSize);

  // Build foreground gradient (or solid fill)
  const fillGrad = ctx.createLinearGradient(0, 0, pixelSize, pixelSize);
  fillGrad.addColorStop(0, palette.fgStart);
  fillGrad.addColorStop(1, palette.fgEnd);

  // Optional center safe zone clearing when logo is active
  const centerIdx = count / 2;
  const clearRadiusModules = design.centerLogo !== 'none' ? count * 0.14 : 0;

  ctx.fillStyle = fillGrad;
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (isInFinderZone(r, c, count)) continue;
      if (!data[r * count + c]) continue;

      if (clearRadiusModules > 0) {
        const dx = Math.abs(c + 0.5 - centerIdx);
        const dy = Math.abs(r + 0.5 - centerIdx);
        if (dx < clearRadiusModules && dy < clearRadiusModules) {
          continue;
        }
      }

      const x = origin + c * cellSize;
      const y = origin + r * cellSize;

      switch (design.shape) {
        case 'dots': {
          ctx.beginPath();
          ctx.arc(x + cellSize / 2, y + cellSize / 2, cellSize * 0.43, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'diamond': {
          const cx = x + cellSize / 2;
          const cy = y + cellSize / 2;
          const rad = cellSize * 0.48;
          ctx.beginPath();
          ctx.moveTo(cx, cy - rad);
          ctx.lineTo(cx + rad, cy);
          ctx.lineTo(cx, cy + rad);
          ctx.lineTo(cx - rad, cy);
          ctx.closePath();
          ctx.fill();
          break;
        }
        case 'pillars': {
          const hasAbove = r > 0 && !isInFinderZone(r - 1, c, count) && Boolean(data[(r - 1) * count + c]);
          const hasBelow = r < count - 1 && !isInFinderZone(r + 1, c, count) && Boolean(data[(r + 1) * count + c]);
          const padX = cellSize * 0.11;
          const w = cellSize - padX * 2;
          const topY = hasAbove ? y - 0.5 : y + padX;
          const botY = hasBelow ? y + cellSize + 0.5 : y + cellSize - padX;
          drawRoundedRect(ctx, x + padX, topY, w, botY - topY, hasAbove && hasBelow ? 0 : w / 2);
          ctx.fill();
          break;
        }
        case 'rounded': {
          const pad = cellSize * 0.08;
          drawRoundedRect(ctx, x + pad, y + pad, cellSize - pad * 2, cellSize - pad * 2, cellSize * 0.28);
          ctx.fill();
          break;
        }
        case 'classic':
        default: {
          ctx.fillRect(x, y, cellSize + 0.35, cellSize + 0.35);
          break;
        }
      }
    }
  }

  // Draw the three custom corner finder eyes
  drawFinderEye(ctx, origin, origin, cellSize, design.eye, palette.eyeColor, palette.bg);
  drawFinderEye(ctx, origin + (count - 7) * cellSize, origin, cellSize, design.eye, palette.eyeColor, palette.bg);
  drawFinderEye(ctx, origin, origin + (count - 7) * cellSize, cellSize, design.eye, palette.eyeColor, palette.bg);

  // Draw optional center emblem inside the H-level safe zone
  if (design.centerLogo !== 'none') {
    const badgeSize = cellSize * count * 0.22;
    const bx = (pixelSize - badgeSize) / 2;
    const by = (pixelSize - badgeSize) / 2;

    ctx.fillStyle = palette.bg;
    drawRoundedRect(ctx, bx - 6, by - 6, badgeSize + 12, badgeSize + 12, badgeSize * 0.28);
    ctx.fill();

    ctx.fillStyle = design.centerLogo === 'pdf' ? '#DC2626' : palette.eyeColor;
    drawRoundedRect(ctx, bx, by, badgeSize, badgeSize, badgeSize * 0.24);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (design.centerLogo === 'pdf') {
      ctx.font = `700 ${Math.round(badgeSize * 0.32)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText('PDF', pixelSize / 2, pixelSize / 2 + 1);
    } else {
      ctx.font = `700 ${Math.round(badgeSize * 0.4)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText('QR', pixelSize / 2, pixelSize / 2 + 1);
    }
  }

  return true;
}

export function exportStyledQrPng(value: string, design: QrDesignConfig, fileName: string): void {
  const offscreen = document.createElement('canvas');
  const ok = renderStyledQrToCanvas(offscreen, value, design, 1024);
  if (!ok) return;
  const dataUrl = offscreen.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

interface StyledQrCanvasProps {
  value: string;
  design: QrDesignConfig;
  className?: string;
}

export function StyledQrCanvas({ value, design, className = '' }: StyledQrCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvasRef.current || !value) return;
    renderStyledQrToCanvas(canvasRef.current, value, design, 640);
  }, [value, design]);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Custom styled QR code"
      className={`block select-none rounded-xl ${className}`}
    />
  );
}

interface QrDesignerControlsProps {
  design: QrDesignConfig;
  onChange: (next: QrDesignConfig) => void;
  lang: Language;
}

export function QrDesignerControls({ design, onChange, lang }: QrDesignerControlsProps) {
  const isUr = lang === 'ur';

  const shapes = useMemo<{ id: QrModuleShape; label: string }[]>(
    () => [
      { id: 'classic', label: isUr ? 'کلاسک' : 'Classic' },
      { id: 'rounded', label: isUr ? 'گول' : 'Rounded' },
      { id: 'dots', label: isUr ? 'نقطے' : 'Dots' },
      { id: 'diamond', label: isUr ? 'ہیرے' : 'Diamond' },
      { id: 'pillars', label: isUr ? 'ستون' : 'Pillars' },
    ],
    [isUr],
  );

  const eyes = useMemo<{ id: QrEyeShape; label: string }[]>(
    () => [
      { id: 'square', label: isUr ? 'مربع' : 'Square' },
      { id: 'rounded', label: isUr ? 'گول کونے' : 'Soft' },
      { id: 'circle', label: isUr ? 'دائرہ' : 'Circle' },
    ],
    [isUr],
  );

  const logos = useMemo<{ id: QrCenterLogo; label: string }[]>(
    () => [
      { id: 'none', label: isUr ? 'خالی' : 'Clean' },
      { id: 'brand', label: 'QR' },
      { id: 'pdf', label: 'PDF' },
    ],
    [isUr],
  );

  return (
    <div className="mt-5 w-full rounded-2xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#0F1521] p-4 text-start space-y-4">
      <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
        <Palette className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
        <span>{isUr ? 'کیو آر ڈیزائن بدلیں' : 'Customize QR design'}</span>
      </div>

      {/* Shapes */}
      <div>
        <div className="mb-1.5 text-[11px] font-medium text-[#5B6678] dark:text-[#94A3B8]">
          {isUr ? 'شکل (Shape)' : 'Pattern shape'}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {shapes.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onChange({ ...design, shape: s.id })}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                design.shape === s.id
                  ? 'bg-[#1D4ED8] text-white'
                  : 'bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] text-[#334155] dark:text-[#CBD5E1] hover:bg-[#EEF2F6] dark:hover:bg-[#1E293B]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Eye frame + Center emblem */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <div className="mb-1.5 text-[11px] font-medium text-[#5B6678] dark:text-[#94A3B8]">
            {isUr ? 'کونوں کا انداز' : 'Corner eyes'}
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#EEF2F6] dark:bg-[#131926] p-1">
            {eyes.map((e) => (
              <button
                key={e.id}
                type="button"
                onClick={() => onChange({ ...design, eye: e.id })}
                className={`min-h-[32px] rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  design.eye === e.id
                    ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                    : 'text-[#5B6678] dark:text-[#94A3B8]'
                }`}
              >
                {e.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1.5 text-[11px] font-medium text-[#5B6678] dark:text-[#94A3B8]">
            {isUr ? 'درمیانی بیج' : 'Center badge'}
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#EEF2F6] dark:bg-[#131926] p-1">
            {logos.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => onChange({ ...design, centerLogo: l.id })}
                className={`min-h-[32px] rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  design.centerLogo === l.id
                    ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                    : 'text-[#5B6678] dark:text-[#94A3B8]'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Color palettes */}
      <div>
        <div className="mb-1.5 text-[11px] font-medium text-[#5B6678] dark:text-[#94A3B8]">
          {isUr ? 'رنگ' : 'Color theme'}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {QR_PALETTES.map((p) => {
            const active = design.paletteId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => onChange({ ...design, paletteId: p.id })}
                aria-label={p.label}
                title={p.label}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#1D4ED8] bg-white dark:bg-[#131926] text-[#0F172A] dark:text-[#F1F5F9] ring-2 ring-[#1D4ED8]/20'
                    : 'border-[#E4E7EC] dark:border-[#232D3F] bg-white dark:bg-[#131926] text-[#5B6678] dark:text-[#94A3B8]'
                }`}
              >
                <span
                  className="h-3.5 w-3.5 rounded-full shrink-0"
                  style={{
                    background: `linear-gradient(135deg, ${p.fgStart}, ${p.fgEnd})`,
                  }}
                />
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
