import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check } from 'lucide-react';

// Deterministic 9x9 QR matrix layout: true = active module
const MATRIX_SIZE = 9;

interface CellMeta {
  row: number;
  col: number;
  isFinder: boolean;
  isFinderCore: boolean;
  isDataOn: boolean;
  orderIndex: number;
  generation: number; // 0 = seed center, 1 = quad split, 2 = 16-cell split, 3 = full matrix
  parentX: number; // normalized -1..1 offset of division parent
  parentY: number;
  particleAngle: number;
  particleCurve: number;
  particleDelay: number;
}

const DATA_PATTERN: readonly string[] = [
  '111010111',
  '101001101',
  '111010111',
  '010110010',
  '101101101',
  '010011010',
  '111010101',
  '101001011',
  '111010110',
];

function buildMatrixCells(): CellMeta[] {
  const cells: CellMeta[] = [];
  const center = (MATRIX_SIZE - 1) / 2;
  const activeIndices: number[] = [];

  for (let r = 0; r < MATRIX_SIZE; r++) {
    for (let c = 0; c < MATRIX_SIZE; c++) {
      const inTL = r < 3 && c < 3;
      const inTR = r < 3 && c >= MATRIX_SIZE - 3;
      const inBL = r >= MATRIX_SIZE - 3 && c < 3;
      const isFinder = inTL || inTR || inBL;
      const isFinderCore = (r === 1 && c === 1) || (r === 1 && c === 7) || (r === 7 && c === 1);
      const isDataOn = DATA_PATTERN[r][c] === '1';

      const dx = c - center;
      const dy = r - center;
      const dist = Math.hypot(dx, dy);

      // Fractal division generation based on distance from seed center
      let generation = 3;
      if (r === 4 && c === 4) generation = 0;
      else if (dist <= 1.6) generation = 1;
      else if (dist <= 3.1) generation = 2;

      // Slight radial parent bias so cells visibly split outward from the center seed
      const nx = dist > 0 ? dx / dist : 0;
      const ny = dist > 0 ? dy / dist : 0;
      const hash = Math.sin((r + 1) * 19.13 + (c + 1) * 73.71) * 43758.5453;
      const frac = hash - Math.floor(hash);

      const cell: CellMeta = {
        row: r,
        col: c,
        isFinder,
        isFinderCore,
        isDataOn,
        orderIndex: 0,
        generation,
        parentX: nx * 0.55,
        parentY: ny * 0.55,
        particleAngle: Math.atan2(dy, dx),
        particleCurve: (frac - 0.5) * 1.4,
        particleDelay: frac * 0.14,
      };
      cells.push(cell);
      if (isDataOn) activeIndices.push(cells.length - 1);
    }
  }

  activeIndices.sort((a, b) => {
    const ca = cells[a];
    const cb = cells[b];
    const da = Math.hypot(ca.row - center, ca.col - center) + (ca.row + ca.col) * 0.12;
    const db = Math.hypot(cb.row - center, cb.col - center) + (cb.row + cb.col) * 0.12;
    return da - db;
  });

  activeIndices.forEach((idx, pos) => {
    cells[idx].orderIndex = (pos + 1) / activeIndices.length;
  });

  return cells;
}

const MATRIX_CELLS = buildMatrixCells();

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeInCubic(t: number): number {
  return t * t * t;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

interface BootMatrixLoaderProps {
  visible: boolean;
  onComplete: (mode?: 'natural' | 'skip') => void;
  labelCalibrating: string;
  labelReady: string;
  skipLabel: string;
  brandName: string;
}

/**
 * 60fps Fractal QR Splash -> Finder Lock-In -> Dissolve-into-Camera-Lens animation.
 * Strictly capped at <= 2.0s so it never blocks the user.
 */
export function BootMatrixLoader({
  visible,
  onComplete,
  labelCalibrating,
  labelReady,
  skipLabel,
  brandName,
}: BootMatrixLoaderProps) {
  const prefersReducedMotion = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const completedRef = useRef(false);
  const [phase, setPhase] = useState<'divide' | 'lock' | 'dissolve'>('divide');

  useEffect(() => {
    if (!visible) return;
    completedRef.current = false;
    setPhase('divide');

    const finish = (mode: 'natural' | 'skip') => {
      if (completedRef.current) return;
      completedRef.current = true;
      onComplete(mode);
    };

    // Safety cap: never block the user beyond 2.0s
    const hardTimeout = setTimeout(() => finish('natural'), 1950);

    if (prefersReducedMotion) {
      setPhase('lock');
      const doneTimer = setTimeout(() => finish('natural'), 320);
      return () => {
        clearTimeout(hardTimeout);
        clearTimeout(doneTimer);
      };
    }

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) {
      return () => clearTimeout(hardTimeout);
    }

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = 320;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const gridSpan = 168;
    const step = gridSpan / MATRIX_SIZE;
    const cellBase = step * 0.82;
    const gridLeft = cx - gridSpan / 2;
    const gridTop = cy - gridSpan / 2;

    const totalMs = 1480;
    const start = performance.now();
    let rafId = 0;
    let lastPhase: 'divide' | 'lock' | 'dissolve' = 'divide';

    const renderFrame = (now: number) => {
      const elapsed = now - start;
      const p = clamp01(elapsed / totalMs);

      const nextPhase: 'divide' | 'lock' | 'dissolve' =
        p < 0.44 ? 'divide' : p < 0.64 ? 'lock' : 'dissolve';
      if (nextPhase !== lastPhase) {
        lastPhase = nextPhase;
        setPhase(nextPhase);
      }

      ctx.clearRect(0, 0, size, size);

      // Phase windows
      // Divide: 0.00 -> 0.44 (single square -> 4 -> 16 -> full 9x9 matrix)
      // Lock:   0.44 -> 0.64 (finder corners snap & flash cobalt lock brackets)
      // Dissolve: 0.64 -> 1.00 (cells become particles spiraling into camera lens)
      const dissolveT = p > 0.64 ? clamp01((p - 0.64) / 0.36) : 0;
      const lockT = p > 0.42 ? clamp01((p - 0.42) / 0.2) : 0;

      // Subtle optical aperture ring behind matrix during lock & dissolve
      if (lockT > 0) {
        const ringAlpha =
          p < 0.64
            ? 0.25 * easeOutCubic(lockT)
            : 0.25 + 0.65 * Math.sin(clamp01(dissolveT * 1.15) * Math.PI);
        const lensRadius =
          p < 0.64
            ? 108 - 18 * easeOutCubic(lockT)
            : 90 - 66 * easeInCubic(clamp01(dissolveT * 1.25));
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(8, lensRadius), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(96, 165, 250, ${Math.max(0, ringAlpha).toFixed(3)})`;
        ctx.lineWidth = p > 0.64 ? 3 : 1.75;
        ctx.stroke();

        // Inner lens iris blades glow when particles converge
        if (dissolveT > 0.25) {
          const coreGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 38 * (1 - dissolveT * 0.4));
          coreGrad.addColorStop(0, `rgba(96, 165, 250, ${(0.85 * Math.sin(dissolveT * Math.PI)).toFixed(3)})`);
          coreGrad.addColorStop(0.5, `rgba(29, 78, 216, ${(0.4 * Math.sin(dissolveT * Math.PI)).toFixed(3)})`);
          coreGrad.addColorStop(1, 'rgba(29, 78, 216, 0)');
          ctx.fillStyle = coreGrad;
          ctx.beginPath();
          ctx.arc(cx, cy, 42, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw corner finder lock-in brackets
      if (lockT > 0 && dissolveT < 0.65) {
        const bracketAlpha = easeOutCubic(lockT) * (1 - clamp01(dissolveT / 0.55));
        const offset = (1 - easeOutBack(Math.min(1, lockT * 1.15))) * 16;
        const pad = 10 + offset;
        const arm = 22;
        const l = gridLeft - pad;
        const r = gridLeft + gridSpan + pad;
        const t = gridTop - pad;
        const b = gridTop + gridSpan + pad;
        ctx.save();
        ctx.strokeStyle = `rgba(96, 165, 250, ${bracketAlpha.toFixed(3)})`;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const corners: [number, number, number, number][] = [
          [l, t, 1, 1],
          [r, t, -1, 1],
          [l, b, 1, -1],
          [r, b, -1, -1],
        ];
        for (const [x, y, sx, sy] of corners) {
          ctx.beginPath();
          ctx.moveTo(x + sx * arm, y);
          ctx.lineTo(x, y);
          ctx.lineTo(x, y + sy * arm);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Draw cells: single seed square -> fractal multiplication -> lock snap -> dissolve vortex
      for (const cell of MATRIX_CELLS) {
        if (!cell.isDataOn) continue;

        const targetX = gridLeft + cell.col * step + step / 2;
        const targetY = gridTop + cell.row * step + step / 2;

        // Generation start/end windows during 0..0.44
        const genStart = cell.generation * 0.085;
        const genEnd = genStart + 0.16;
        const spawnT = clamp01((p - genStart) / (genEnd - genStart));
        if (spawnT <= 0) continue;

        const spawnEase = easeOutBack(spawnT);
        let drawX = cx + (targetX - cx) * spawnEase;
        let drawY = cy + (targetY - cy) * spawnEase;
        let scale = cell.generation === 0 ? 1.5 - 0.5 * easeOutCubic(spawnT) : 0.28 + 0.72 * spawnEase;
        let alpha = easeOutCubic(spawnT);
        let radius = cellBase * 0.2;

        // Crisp finder snap-in bounce at 0.44..0.60
        if (cell.isFinder && lockT > 0 && dissolveT === 0) {
          const snapPulse = Math.sin(clamp01(lockT * 1.4) * Math.PI);
          scale *= 1 + 0.16 * snapPulse;
        }

        // Particle dissolve spiraling inward to camera lens
        if (dissolveT > 0) {
          const localD = clamp01((dissolveT - cell.particleDelay) / (1 - cell.particleDelay));
          const inward = easeInCubic(localD);
          const swirlAngle = cell.particleAngle + cell.particleCurve * localD * 1.8;
          const startDist = Math.hypot(targetX - cx, targetY - cy);
          const burstDist = Math.sin(localD * Math.PI) * 18;
          const currentDist = Math.max(0, (startDist + burstDist) * (1 - inward));
          drawX = cx + Math.cos(swirlAngle) * currentDist;
          drawY = cy + Math.sin(swirlAngle) * currentDist;
          scale *= 1 - 0.78 * inward;
          radius = cellBase * (0.2 + 0.35 * localD);
          alpha *= 1 - clamp01((localD - 0.68) / 0.32);
        }

        const w = cellBase * Math.max(0.08, scale);
        ctx.save();
        ctx.globalAlpha = clamp01(alpha);
        if (cell.isFinderCore || (cell.isFinder && lockT > 0.25)) {
          ctx.fillStyle = dissolveT > 0.25 ? '#93C5FD' : '#3B82F6';
        } else if (cell.isFinder) {
          ctx.fillStyle = '#60A5FA';
        } else {
          ctx.fillStyle = '#F8FAFC';
        }
        drawRoundedRect(ctx, drawX - w / 2, drawY - w / 2, w, w, radius * Math.max(0.2, scale));
        ctx.fill();
        ctx.restore();
      }

      // Final iris flash at lens center
      if (dissolveT > 0.72) {
        const flashT = clamp01((dissolveT - 0.72) / 0.28);
        const flashR = 14 + flashT * 180;
        ctx.save();
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, flashR);
        grad.addColorStop(0, `rgba(255, 255, 255, ${(0.9 * (1 - flashT * 0.5)).toFixed(3)})`);
        grad.addColorStop(0.35, `rgba(96, 165, 250, ${(0.55 * (1 - flashT)).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(11, 15, 23, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, flashR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (p < 1) {
        rafId = requestAnimationFrame(renderFrame);
      } else {
        finish('natural');
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      clearTimeout(hardTimeout);
      cancelAnimationFrame(rafId);
    };
  }, [visible, onComplete, prefersReducedMotion]);

  const statusText = phase === 'divide' ? labelCalibrating : labelReady;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="qrdrop-bootloader"
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#0B0F17]"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.06 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          aria-live="polite"
          aria-label="Loading QR Drop"
        >
          {/* Skip button */}
          <button
            type="button"
            onClick={() => {
              if (!completedRef.current) {
                completedRef.current = true;
                onComplete('skip');
              }
            }}
            className="absolute top-6 right-6 z-20 min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-medium text-[#CBD5E1] opacity-80 transition-opacity hover:bg-white/10 hover:opacity-100"
          >
            {skipLabel}
          </button>

          <div className="relative flex flex-col items-center px-6 text-center">
            {prefersReducedMotion ? (
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#1D4ED8] text-white">
                <Check className="h-9 w-9" />
              </div>
            ) : (
              <canvas
                ref={canvasRef}
                className="h-[280px] w-[280px] sm:h-[320px] sm:w-[320px]"
                aria-hidden="true"
              />
            )}

            <motion.div
              animate={{ opacity: phase === 'dissolve' ? 0 : 1, y: phase === 'dissolve' ? 8 : 0 }}
              transition={{ duration: 0.25 }}
              className="mt-2 flex flex-col items-center"
            >
              <span className="text-base font-bold tracking-tight text-white">{brandName}</span>
              <p className="mt-1 text-xs text-[#94A3B8]">{statusText}</p>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

interface MatrixTransferLoaderProps {
  progress: number; // 0..100
  complete?: boolean;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'light' | 'dark' | 'auto';
}

export function MatrixTransferLoader({
  progress,
  complete = false,
  size = 'md',
  tone = 'auto',
}: MatrixTransferLoaderProps) {
  const clamped = Math.max(0, Math.min(100, progress));
  const ratio = clamped / 100;
  const prefersReducedMotion = useReducedMotion();

  const cellDim =
    size === 'sm'
      ? 'h-2 w-2 rounded-[2px]'
      : size === 'lg'
        ? 'h-3.5 w-3.5 rounded-[3px]'
        : 'h-2.5 w-2.5 rounded-[2.5px]';

  const gapClass = size === 'sm' ? 'gap-[3px]' : size === 'lg' ? 'gap-1.5' : 'gap-1';

  const inactiveClass =
    tone === 'dark'
      ? 'bg-white/10'
      : tone === 'light'
        ? 'bg-[#E2E8F0]'
        : 'bg-[#E2E8F0] dark:bg-[#1E293B]';

  const activeFinderClass = complete
    ? 'bg-[#059669] dark:bg-[#34D399]'
    : 'bg-[#1D4ED8] dark:bg-[#3B82F6]';

  const activeDataClass = complete
    ? 'bg-[#10B981] dark:bg-[#6EE7B7]'
    : tone === 'dark'
      ? 'bg-white'
      : tone === 'light'
        ? 'bg-[#0F172A]'
        : 'bg-[#0F172A] dark:bg-[#E2E8F0]';

  return (
    <div className="relative inline-flex items-center justify-center">
      <div
        className={`relative grid ${gapClass} transition-transform duration-300 ${complete ? 'scale-95 opacity-35' : 'scale-100 opacity-100'}`}
        style={{ gridTemplateColumns: `repeat(${MATRIX_SIZE}, minmax(0, 1fr))` }}
        aria-hidden="true"
      >
        {MATRIX_CELLS.map((cell) => {
          const isLit = complete || (cell.isDataOn && ratio >= cell.orderIndex * 0.96);
          return (
            <span
              key={`${cell.row}-${cell.col}`}
              className={`${cellDim} transition-all duration-150 ${
                isLit
                  ? cell.isFinder
                    ? activeFinderClass
                    : activeDataClass
                  : inactiveClass
              }`}
              style={{
                transform: isLit ? 'scale(1)' : cell.isDataOn ? 'scale(0.68)' : 'scale(0.85)',
              }}
            />
          );
        })}

        {!complete && !prefersReducedMotion && clamped > 0 && clamped < 100 && (
          <motion.span
            className="pointer-events-none absolute inset-x-0 h-[2px] rounded-full bg-[#3B82F6]"
            animate={{ top: ['0%', '100%', '0%'] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}
      </div>

      {complete && (
        <motion.div
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 360, damping: 22 }}
          className="absolute flex h-11 w-11 items-center justify-center rounded-full bg-[#047857] text-white shadow-lg"
        >
          <Check className="h-6 w-6" strokeWidth={2.6} />
        </motion.div>
      )}
    </div>
  );
}
