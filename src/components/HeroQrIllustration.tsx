import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { ThemeMode } from '../types.ts';

interface Props {
  theme: ThemeMode;
  className?: string;
}

const GRID = 15;
const CELL_COUNT = GRID * GRID;

// Pre-computed deterministic 15x15 QR pattern (zero runtime allocations)
const CELL_ACTIVE = new Uint8Array(CELL_COUNT);
const CELL_FINDER = new Uint8Array(CELL_COUNT); // 1 = outer ring/core, 2 = finder eye core
const CELL_STAGGER = new Float32Array(CELL_COUNT); // diagonal 0..0.68 stagger threshold

(function initPattern() {
  let seed = 9187;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const setFinder = (ox: number, oy: number) => {
    for (let dy = 0; dy < 5; dy++) {
      for (let dx = 0; dx < 5; dx++) {
        const idx = (oy + dy) * GRID + (ox + dx);
        const onBorder = dx === 0 || dx === 4 || dy === 0 || dy === 4;
        const isCore = dx === 2 && dy === 2;
        if (onBorder) {
          CELL_ACTIVE[idx] = 1;
          CELL_FINDER[idx] = 1;
        } else if (isCore) {
          CELL_ACTIVE[idx] = 1;
          CELL_FINDER[idx] = 2;
        } else {
          CELL_ACTIVE[idx] = 0;
          CELL_FINDER[idx] = 0;
        }
      }
    }
  };

  for (let r = 0; r < GRID; r++) {
    for (let c = 0; c < GRID; c++) {
      const idx = r * GRID + c;
      CELL_STAGGER[idx] = ((r + c) / ((GRID - 1) * 2)) * 0.65;

      // Skip quiet margin around the 3 corner finder patterns
      const inTL = r < 6 && c < 6;
      const inTR = r < 6 && c >= GRID - 6;
      const inBL = r >= GRID - 6 && c < 6;
      if (inTL || inTR || inBL) continue;

      // Timing strips + deterministic data density
      const isTiming = (r === 6 && c % 2 === 0) || (c === 6 && r % 2 === 0);
      CELL_ACTIVE[idx] = isTiming || nextRand() > 0.44 ? 1 : 0;
    }
  }

  setFinder(0, 0);
  setFinder(GRID - 5, 0);
  setFinder(0, GRID - 5);
})();

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

/**
 * Stylized Canvas Hero QR Illustration:
 * - Deterministic fixed-seed 15x15 pattern with 3 corner finder eyes.
 * - Single 0->1 entrance timeline (~800ms) with diagonal top-left -> bottom-right stagger.
 * - Continuous 2.5s vertical accent scan line + independent corner finder pulse.
 * - Gentle 3s breathing scale (0.97 -> 1.03) on GPU transform.
 * - Allocation-free draw loop + reduced-motion static fallback.
 */
export function HeroQrIllustration({ theme, className = 'h-36 w-36 sm:h-40 sm:w-40' }: Props) {
  const prefersReducedMotion = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { alpha: true });
    if (!canvas || !ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = 180;
    canvas.width = Math.floor(size * dpr);
    canvas.height = Math.floor(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pad = 12;
    const inner = size - pad * 2;
    const step = inner / GRID;
    const baseCell = step * 0.8;

    const isDark = theme === 'dark';
    const dataColor = isDark ? '#E2E8F0' : '#0F172A';
    const accentColor = isDark ? '#60A5FA' : '#1D4ED8';
    const accentSoft = isDark ? 'rgba(96, 165, 250, 0.24)' : 'rgba(29, 78, 216, 0.22)';
    const accentClear = isDark ? 'rgba(96, 165, 250, 0)' : 'rgba(29, 78, 216, 0)';
    const finderGlow = isDark ? '#93C5FD' : '#2563EB';
    const bgCard = isDark ? '#0B0F17' : '#FFFFFF';
    const borderCol = isDark ? '#1E293B' : '#E2E8F0';

    const drawStatic = (entryProgress: number, elapsedSec: number, showScan: boolean) => {
      ctx.clearRect(0, 0, size, size);

      // Subtle framed plate
      ctx.fillStyle = bgCard;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(0.75, 0.75, size - 1.5, size - 1.5);

      const finderPulse = showScan ? 0.5 + 0.5 * Math.sin(elapsedSec * 2.4 + 0.8) : 0.35;

      for (let r = 0; r < GRID; r++) {
        const yCenter = pad + r * step + step * 0.5;
        for (let c = 0; c < GRID; c++) {
          const idx = r * GRID + c;
          if (CELL_ACTIVE[idx] === 0) continue;

          const localT = clamp01((entryProgress - CELL_STAGGER[idx]) / 0.35);
          if (localT <= 0) continue;
          const eased = easeOutCubic(localT);
          const fType = CELL_FINDER[idx];
          const extraScale = fType === 2 && showScan ? 1 + 0.1 * finderPulse : 1;
          const w = baseCell * (0.45 + 0.55 * eased) * extraScale;
          const xCenter = pad + c * step + step * 0.5;

          ctx.globalAlpha = eased;
          if (fType === 2) {
            ctx.fillStyle = finderPulse > 0.55 ? finderGlow : accentColor;
          } else if (fType === 1) {
            ctx.fillStyle = accentColor;
          } else {
            ctx.fillStyle = dataColor;
          }
          ctx.fillRect(xCenter - w * 0.5, yCenter - w * 0.5, w, w);
        }
      }

      // Continuous vertical scan line (2.5s cycle)
      if (showScan && entryProgress >= 0.92) {
        const cycle = (elapsedSec % 2.5) / 2.5;
        const sweepY = pad + cycle * inner;
        const bandH = 26;
        const grad = ctx.createLinearGradient(0, sweepY - bandH, 0, sweepY + 4);
        grad.addColorStop(0, accentClear);
        grad.addColorStop(0.85, accentSoft);
        grad.addColorStop(1, accentColor);
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = grad;
        ctx.fillRect(pad - 2, sweepY - bandH, inner + 4, bandH);
        ctx.fillStyle = accentColor;
        ctx.fillRect(pad - 2, sweepY - 1, inner + 4, 2);
      }

      ctx.globalAlpha = 1;
    };

    if (prefersReducedMotion) {
      drawStatic(1, 0, false);
      return;
    }

    const start = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const elapsedMs = now - start;
      const entryProgress = clamp01(elapsedMs / 800);
      drawStatic(entryProgress, elapsedMs / 1000, true);
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [prefersReducedMotion, theme]);

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-2xl overflow-hidden shadow-sm ${
        prefersReducedMotion ? '' : 'animate-hero-qr-breathe'
      } ${className}`}
    >
      <canvas
        ref={canvasRef}
        className="h-full w-full"
        aria-label="Animated QR code illustration"
        role="img"
      />
    </div>
  );
}

/**
 * Light & dark theme side-by-side preview helper for HeroQrIllustration.
 */
export function HeroQrThemePreviews() {
  return (
    <div className="flex items-center gap-4">
      <HeroQrIllustration theme="light" className="h-28 w-28" />
      <HeroQrIllustration theme="dark" className="h-28 w-28" />
    </div>
  );
}
