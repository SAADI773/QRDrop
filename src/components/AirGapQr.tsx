import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  Pause,
  Play,
  Plus,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import { formatBytes } from '../lib/format.ts';
import type { AirGapPackage } from '../lib/airgap.ts';
import type { Copy } from '../lib/i18n.ts';
import type { Language } from '../types.ts';

interface Props {
  pkg: AirGapPackage;
  t: Copy;
  lang: Language;
  onClose: () => void;
}

export function AirGapSenderCard({ pkg, t, lang, onClose }: Props) {
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const frameCanvasesRef = useRef<HTMLCanvasElement[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastSwitchRef = useRef<number>(0);

  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [fps, setFps] = useState<2 | 4 | 6 | 8>(4);
  const [frameIdx, setFrameIdx] = useState(0);

  const total = pkg.frames.length;

  // Pre-render all QR frames once into offscreen canvases for zero-jank rAF playback
  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setFrameIdx(0);

    (async () => {
      const canvases: HTMLCanvasElement[] = [];
      for (const frame of pkg.frames) {
        if (cancelled) return;
        const c = document.createElement('canvas');
        await QRCode.toCanvas(c, frame, {
          width: 420,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: {
            dark: '#000000',
            light: '#FFFFFF',
          },
        });
        canvases.push(c);
      }
      if (!cancelled) {
        frameCanvasesRef.current = canvases;
        setReady(true);
      }
    })().catch(() => {
      if (!cancelled) setReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [pkg]);

  // Paint the current frame onto the visible canvas
  useEffect(() => {
    if (!ready) return;
    const dest = displayCanvasRef.current;
    const src = frameCanvasesRef.current[frameIdx];
    if (!dest || !src) return;
    if (dest.width !== src.width || dest.height !== src.height) {
      dest.width = src.width;
      dest.height = src.height;
    }
    const ctx = dest.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, dest.width, dest.height);
      ctx.drawImage(src, 0, 0);
    }
  }, [ready, frameIdx]);

  // requestAnimationFrame cycling loop
  useEffect(() => {
    if (!ready || !playing || total <= 1) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    const intervalMs = 1000 / fps;
    lastSwitchRef.current = performance.now();

    const tick = (ts: number) => {
      if (ts - lastSwitchRef.current >= intervalMs) {
        lastSwitchRef.current = ts;
        setFrameIdx((prev) => (prev + 1) % total);
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [ready, playing, fps, total]);

  const stepFrame = (delta: number) => {
    setPlaying(false);
    setFrameIdx((prev) => (prev + delta + total) % total);
  };

  return (
    <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EEF0F4] dark:border-[#1E293B]">
        <div className="min-w-0 flex-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857] dark:text-[#6EE7B7]">
            <Radio className="h-3.5 w-3.5 shrink-0" />
            <span>{t.airGapBadge}</span>
          </div>
          <h2 className="mt-1 text-base sm:text-lg font-bold text-[#0F172A] dark:text-[#F1F5F9] truncate">
            {pkg.meta.name}
          </h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
            <span>{formatBytes(pkg.originalBytes)}</span>
            <span aria-hidden="true">→</span>
            <span>{formatBytes(pkg.compressedBytes)} compressed</span>
            <span aria-hidden="true">·</span>
            <span>
              {total} {lang === 'ur' ? 'فریمز' : total === 1 ? 'frame' : 'frames'}
            </span>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-xl bg-[#ECFDF5] dark:bg-[#064E3B]/35 px-3 py-1.5 text-xs font-semibold text-[#065F46] dark:text-[#6EE7B7]">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>AES-GCM</span>
        </span>
      </div>

      <div className="mt-5 flex flex-col items-center text-center">
        <h3 className="text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
          {t.airGapReadyTitle}
        </h3>
        <p className="mt-1 max-w-md text-xs text-[#5B6678] dark:text-[#94A3B8]">
          {t.airGapZeroServerNote}
        </p>

        {/* Crisp high-contrast QR display */}
        <div className="mt-5 rounded-3xl bg-white p-4 shadow-sm border border-[#E4E7EC]">
          <canvas
            ref={displayCanvasRef}
            className="h-60 w-60 sm:h-72 sm:w-72 block"
          />
        </div>

        {/* Frame counter & slot progress */}
        <div className="mt-4 w-full max-w-xs space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] tabular-nums">
            <span>
              {lang === 'ur' ? 'فریم' : 'Frame'} {frameIdx + 1} / {total}
            </span>
            <span className="font-mono text-[#64748B] dark:text-[#94A3B8]">
              {fps} FPS
            </span>
          </div>
          <div
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${Math.min(total, 16)}, minmax(0, 1fr))` }}
          >
            {pkg.frames.map((f, idx) => (
              <button
                key={f.slice(0, 18) + idx}
                type="button"
                aria-label={`Frame ${idx + 1}`}
                onClick={() => {
                  setPlaying(false);
                  setFrameIdx(idx);
                }}
                className={`h-2 rounded-full transition-colors ${
                  idx === frameIdx
                    ? 'bg-[#059669]'
                    : 'bg-[#E2E8F0] dark:bg-[#1E293B] hover:bg-[#CBD5E1]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Playback & FPS controls */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {total > 1 && (
            <>
              <button
                type="button"
                onClick={() => stepFrame(-1)}
                aria-label="Previous frame"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#1A2233] text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#EEF2F6]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#059669] px-4 py-2 text-xs font-semibold text-white hover:bg-[#047857]"
              >
                {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <span>
                  {playing
                    ? lang === 'ur' ? 'روکیں' : 'Pause'
                    : lang === 'ur' ? 'چلائیں' : 'Play'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => stepFrame(1)}
                aria-label="Next frame"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#1A2233] text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#EEF2F6]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        {total > 1 && (
          <div className="mt-3 flex items-center gap-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0F1521] p-1">
            {([2, 4, 6, 8] as const).map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setFps(rate)}
                className={`min-h-[32px] rounded-lg px-3 text-xs font-semibold tabular-nums transition-colors ${
                  fps === rate
                    ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                    : 'text-[#5B6678] dark:text-[#94A3B8]'
                }`}
              >
                {rate} FPS
              </button>
            ))}
          </div>
        )}

        <p className="mt-4 flex items-start justify-center gap-1.5 rounded-xl bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 px-3.5 py-2.5 text-[11px] font-medium leading-snug text-[#1E40AF] dark:text-[#93C5FD] max-w-sm">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{t.pinShareNote}</span>
        </p>

        <div className="mt-5 pt-5 border-t border-[#EEF0F4] dark:border-[#1E293B] w-full flex justify-center">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F172A] dark:bg-[#F1F5F9] px-5 py-2.5 text-sm font-semibold text-white dark:text-[#0F172A] hover:bg-[#1E293B]"
          >
            <Plus className="h-4 w-4" />
            <span>{t.newTransfer}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
