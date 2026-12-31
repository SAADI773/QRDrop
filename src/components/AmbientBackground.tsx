import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { ThemeMode } from '../types.ts';

interface Props {
  theme: ThemeMode;
}

const PARTICLE_COUNT = 38;

/**
 * Full-screen ambient background (Option A): slowly drifting grid of faint QR-like squares.
 * - Pre-computed flat typed arrays (zero object allocations inside the 60fps draw loop).
 * - Strict 8–10% opacity ceiling so foreground content stays crisp and readable.
 * - Respects prefers-reduced-motion with a static soft gradient fallback.
 */
export function AmbientBackground({ theme }: Props) {
  const prefersReducedMotion = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (prefersReducedMotion) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { alpha: true });
    if (!canvas || !ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Deterministic pre-computed particle buffers (zero runtime GC)
    const xBase = new Float32Array(PARTICLE_COUNT);
    const yBase = new Float32Array(PARTICLE_COUNT);
    const sizeArr = new Float32Array(PARTICLE_COUNT);
    const speedX = new Float32Array(PARTICLE_COUNT);
    const speedY = new Float32Array(PARTICLE_COUNT);
    const phaseArr = new Float32Array(PARTICLE_COUNT);
    const depthArr = new Float32Array(PARTICLE_COUNT);
    const alphaBase = new Float32Array(PARTICLE_COUNT);
    const kindArr = new Uint8Array(PARTICLE_COUNT); // 0 = hollow finder square, 1 = solid module

    let seed = 4219;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      xBase[i] = nextRand();
      yBase[i] = nextRand();
      const depth = 0.4 + nextRand() * 0.6;
      depthArr[i] = depth;
      sizeArr[i] = 10 + depth * 22;
      speedX[i] = (nextRand() - 0.5) * 0.008 * depth;
      speedY[i] = -(0.003 + nextRand() * 0.007) * depth;
      phaseArr[i] = nextRand() * Math.PI * 2;
      alphaBase[i] = 0.045 + nextRand() * 0.055; // Strictly 4.5%–10% opacity
      kindArr[i] = nextRand() > 0.68 ? 0 : 1;
    }

    const isDark = theme === 'dark';
    const primaryRgb = isDark ? '96, 165, 250' : '29, 78, 216';
    const secondaryRgb = isDark ? '148, 163, 184' : '71, 85, 105';
    let lastTime = performance.now();
    let elapsedSec = 0;
    let rafId = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      elapsedSec += dt;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        // Wrap drifting normalized coordinates smoothly inside [-0.08, 1.08]
        let nx = xBase[i] + speedX[i] * dt;
        let ny = yBase[i] + speedY[i] * dt;
        if (nx > 1.08) nx = -0.08;
        else if (nx < -0.08) nx = 1.08;
        if (ny < -0.08) ny = 1.08;
        else if (ny > 1.08) ny = -0.08;
        xBase[i] = nx;
        yBase[i] = ny;

        const phase = phaseArr[i];
        const pulse = 0.88 + 0.12 * Math.sin(elapsedSec * 0.9 + phase);
        const alpha = alphaBase[i] * (0.78 + 0.22 * Math.sin(elapsedSec * 0.7 + phase));
        const px = nx * width + Math.sin(elapsedSec * 0.35 + phase) * 8 * depthArr[i];
        const py = ny * height;
        const s = sizeArr[i] * pulse;
        const half = s * 0.5;

        ctx.globalAlpha = alpha;
        if (kindArr[i] === 0) {
          // Stylized hollow QR finder square
          ctx.strokeStyle = `rgb(${primaryRgb})`;
          ctx.lineWidth = 2;
          ctx.strokeRect(px - half, py - half, s, s);
          const inner = s * 0.42;
          ctx.fillStyle = `rgb(${primaryRgb})`;
          ctx.fillRect(px - inner * 0.5, py - inner * 0.5, inner, inner);
        } else {
          ctx.fillStyle = i % 3 === 0 ? `rgb(${primaryRgb})` : `rgb(${secondaryRgb})`;
          ctx.fillRect(px - half, py - half, s, s);
        }
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    window.addEventListener('resize', resize, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [prefersReducedMotion, theme]);

  if (prefersReducedMotion) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-gradient-to-br from-[#EFF6FF]/60 via-transparent to-[#F1F5F9]/50 dark:from-[#1E3A8A]/12 dark:via-transparent dark:to-[#0F172A]/20"
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
