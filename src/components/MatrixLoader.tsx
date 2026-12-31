import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check } from 'lucide-react';

// Deterministic 9x9 QR matrix layout: true = active module
// Top-left, top-right, bottom-left 3x3 finder zones + curated symmetric data pattern
const MATRIX_SIZE = 9;

interface CellMeta {
  row: number;
  col: number;
  isFinder: boolean;
  isDataOn: boolean;
  orderIndex: number; // radial/spiral activation threshold 0..1
  scatterX: number;
  scatterY: number;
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
      const isDataOn = DATA_PATTERN[r][c] === '1';

      // Deterministic pseudo-random scatter vector for boot assembly
      const hash = Math.sin((r + 1) * 12.9898 + (c + 1) * 78.233) * 43758.5453;
      const frac = hash - Math.floor(hash);
      const angle = frac * Math.PI * 2;
      const dist = 36 + (frac * 64);

      const cell: CellMeta = {
        row: r,
        col: c,
        isFinder,
        isDataOn,
        orderIndex: 0,
        scatterX: Math.cos(angle) * dist,
        scatterY: Math.sin(angle) * dist,
      };
      cells.push(cell);
      if (isDataOn) activeIndices.push(cells.length - 1);
    }
  }

  // Sort active cells by distance from center + gentle diagonal bias for organic wave
  activeIndices.sort((a, b) => {
    const ca = cells[a];
    const cb = cells[b];
    const da = Math.hypot(ca.row - center, ca.col - center) + (ca.row + ca.col) * 0.14;
    const db = Math.hypot(cb.row - center, cb.col - center) + (cb.row + cb.col) * 0.14;
    return da - db;
  });

  activeIndices.forEach((idx, pos) => {
    cells[idx].orderIndex = (pos + 1) / activeIndices.length;
  });

  return cells;
}

const MATRIX_CELLS = buildMatrixCells();

interface BootMatrixLoaderProps {
  visible: boolean;
  onComplete: () => void;
  labelCalibrating: string;
  labelReady: string;
  skipLabel: string;
  brandName: string;
}

export function BootMatrixLoader({
  visible,
  onComplete,
  labelCalibrating,
  labelReady,
  skipLabel,
  brandName,
}: BootMatrixLoaderProps) {
  const prefersReducedMotion = useReducedMotion();
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<'assemble' | 'lock' | 'open'>('assemble');

  useEffect(() => {
    if (!visible) return;
    setProgress(0);
    setPhase('assemble');

    if (prefersReducedMotion) {
      setProgress(100);
      setPhase('lock');
      const doneTimer = setTimeout(() => {
        onComplete();
      }, 320);
      return () => clearTimeout(doneTimer);
    }

    const durationMs = 1450;
    const start = performance.now();
    let rafId = 0;
    let lockTimer: ReturnType<typeof setTimeout> | null = null;
    let openTimer: ReturnType<typeof setTimeout> | null = null;

    const frame = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      // Smooth custom ease-out-quart progression
      const eased = 1 - Math.pow(1 - t, 3.2);
      const nextPct = Math.round(eased * 100);
      setProgress(nextPct);

      if (t < 1) {
        rafId = requestAnimationFrame(frame);
      } else {
        setPhase('lock');
        lockTimer = setTimeout(() => {
          setPhase('open');
          openTimer = setTimeout(() => {
            onComplete();
          }, 520);
        }, 280);
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      if (lockTimer) clearTimeout(lockTimer);
      if (openTimer) clearTimeout(openTimer);
    };
  }, [visible, onComplete, prefersReducedMotion]);

  const phaseText = useMemo(() => {
    if (phase === 'lock' || phase === 'open') return labelReady;
    return labelCalibrating;
  }, [phase, labelCalibrating, labelReady]);

  const ratio = progress / 100;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="qrdrop-bootloader"
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          aria-live="polite"
          aria-label="Loading QR Drop"
        >
          {/* Upper precision shutter curtain */}
          <motion.div
            className="absolute inset-x-0 top-0 h-1/2 bg-[#0B0F17]"
            initial={{ y: '0%' }}
            animate={{ y: phase === 'open' ? '-100%' : '0%' }}
            transition={{ duration: 0.55, ease: [0.76, 0, 0.24, 1] }}
          />
          {/* Lower precision shutter curtain */}
          <motion.div
            className="absolute inset-x-0 bottom-0 h-1/2 bg-[#0B0F17]"
            initial={{ y: '0%' }}
            animate={{ y: phase === 'open' ? '100%' : '0%' }}
            transition={{ duration: 0.55, ease: [0.76, 0, 0.24, 1] }}
          />

          {/* Center seam cobalt flash when curtains split */}
          <motion.div
            className="pointer-events-none absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-[#3B82F6]"
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{
              scaleX: phase === 'lock' ? 1 : phase === 'open' ? 1.1 : 0,
              opacity: phase === 'lock' ? 0.95 : phase === 'open' ? 0 : 0,
            }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          />

          {/* Skip button */}
          <motion.button
            type="button"
            onClick={onComplete}
            animate={{ opacity: phase === 'open' ? 0 : 0.7 }}
            whileHover={{ opacity: 1 }}
            className="absolute top-6 right-6 z-20 min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-white/10"
          >
            {skipLabel}
          </motion.button>

          {/* Center QR Matrix Assembly Core */}
          <motion.div
            className="relative z-10 flex flex-col items-center px-6 text-center"
            animate={{
              opacity: phase === 'open' ? 0 : 1,
              scale: phase === 'open' ? 0.92 : phase === 'lock' ? 1.04 : 1,
            }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* Outer optical frame + corner calibration brackets */}
            <div className="relative p-5">
              <motion.span
                className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-[#3B82F6]"
                initial={{ x: -12, y: -12, opacity: 0 }}
                animate={{ x: 0, y: 0, opacity: 1 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              />
              <motion.span
                className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-[#3B82F6]"
                initial={{ x: 12, y: -12, opacity: 0 }}
                animate={{ x: 0, y: 0, opacity: 1 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              />
              <motion.span
                className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-[#3B82F6]"
                initial={{ x: -12, y: 12, opacity: 0 }}
                animate={{ x: 0, y: 0, opacity: 1 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              />
              <motion.span
                className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-[#3B82F6]"
                initial={{ x: 12, y: 12, opacity: 0 }}
                animate={{ x: 0, y: 0, opacity: 1 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              />

              {/* 9x9 QR Matrix Grid */}
              <div
                className="relative grid gap-1.5"
                style={{ gridTemplateColumns: `repeat(${MATRIX_SIZE}, minmax(0, 1fr))` }}
                aria-hidden="true"
              >
                {MATRIX_CELLS.map((cell) => {
                  const locked = cell.isDataOn && ratio >= cell.orderIndex * 0.9;
                  return (
                    <motion.span
                      key={`${cell.row}-${cell.col}`}
                      className="h-3 w-3 sm:h-3.5 sm:w-3.5 rounded-[3px]"
                      initial={
                        prefersReducedMotion
                          ? { opacity: cell.isDataOn ? 1 : 0.08 }
                          : {
                              x: cell.isDataOn ? cell.scatterX : 0,
                              y: cell.isDataOn ? cell.scatterY : 0,
                              scale: cell.isDataOn ? 0.3 : 0.8,
                              opacity: cell.isDataOn ? 0 : 0.08,
                            }
                      }
                      animate={{
                        x: locked || !cell.isDataOn ? 0 : cell.scatterX * (1 - ratio) * 0.65,
                        y: locked || !cell.isDataOn ? 0 : cell.scatterY * (1 - ratio) * 0.65,
                        scale: locked ? 1 : cell.isDataOn ? 0.55 : 0.85,
                        opacity: locked ? 1 : cell.isDataOn ? 0.28 : 0.07,
                        backgroundColor:
                          phase === 'lock' || phase === 'open'
                            ? cell.isFinder
                              ? '#60A5FA'
                              : cell.isDataOn
                                ? '#FFFFFF'
                                : '#1E293B'
                            : locked
                              ? cell.isFinder
                                ? '#3B82F6'
                                : '#E2E8F0'
                              : '#334155',
                      }}
                      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                    />
                  );
                })}

                {/* Precision scanning laser bar */}
                {!prefersReducedMotion && phase === 'assemble' && (
                  <motion.span
                    className="pointer-events-none absolute inset-x-0 h-[2px] rounded-full bg-[#60A5FA] shadow-[0_0_14px_rgba(96,165,250,0.85)]"
                    initial={{ top: '0%', opacity: 0.9 }}
                    animate={{ top: ['0%', '100%', '0%'] }}
                    transition={{ duration: 1.35, repeat: Infinity, ease: 'easeInOut' }}
                  />
                )}
              </div>
            </div>

            {/* Brand wordmark + live tabular counter */}
            <div className="mt-7 flex items-center gap-3 text-white">
              <span className="text-base font-bold tracking-tight">{brandName}</span>
              <span className="h-3.5 w-px bg-white/25" aria-hidden="true" />
              <span dir="ltr" className="font-mono text-base font-semibold text-[#60A5FA] tabular-nums">
                {String(progress).padStart(3, '0')}%
              </span>
            </div>
            <p className="mt-2 text-xs text-[#94A3B8]">{phaseText}</p>
          </motion.div>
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
