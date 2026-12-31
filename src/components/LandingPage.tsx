import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Clock,
  FileText,
  Play,
  QrCode,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import type { Copy } from '../lib/i18n.ts';
import type { ActiveTab, Language, ThemeMode } from '../types.ts';
import { MatrixTransferLoader } from './MatrixLoader.tsx';
import { HeroQrIllustration } from './HeroQrIllustration.tsx';

interface Props {
  t: Copy;
  lang: Language;
  theme: ThemeMode;
  isSignedIn: boolean;
  onNavigate: (tab: ActiveTab) => void;
  onReplayBoot: () => void;
  onToggleLang: () => void;
}

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function LandingPage({ t, lang, theme, isSignedIn, onNavigate, onReplayBoot, onToggleLang }: Props) {
  const prefersReducedMotion = useReducedMotion();
  const [heroProgress, setHeroProgress] = useState(0);
  const [heroComplete, setHeroComplete] = useState(false);
  const [demoRunKey, setDemoRunKey] = useState(0);

  const [sandboxProgress, setSandboxProgress] = useState(64);
  const [sandboxRunning, setSandboxRunning] = useState(false);

  const [activeReceiptStep, setActiveReceiptStep] = useState(0);
  const [heroImgError, setHeroImgError] = useState(false);
  const [deskImgError, setDeskImgError] = useState(false);

  const showcaseRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: showcaseRef,
    offset: ['start end', 'end start'],
  });
  const showcaseScale = useTransform(scrollYProgress, [0, 0.5, 1], [1.06, 1, 1.03]);
  const showcaseY = useTransform(scrollYProgress, [0, 1], [-18, 18]);

  // Continuous live dual-phone beam animation in Hero
  useEffect(() => {
    if (prefersReducedMotion) {
      setHeroProgress(100);
      setHeroComplete(true);
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let rafId = 0;

    const runCycle = () => {
      setHeroComplete(false);
      setHeroProgress(0);
      const start = performance.now();
      const duration = 2200;

      const step = (now: number) => {
        if (cancelled) return;
        const pct = Math.min(100, Math.round(((now - start) / duration) * 100));
        setHeroProgress(pct);
        if (pct < 100) {
          rafId = requestAnimationFrame(step);
        } else {
          setHeroComplete(true);
          timer = setTimeout(() => {
            if (!cancelled) runCycle();
          }, 2200);
        }
      };

      timer = setTimeout(() => {
        if (!cancelled) rafId = requestAnimationFrame(step);
      }, 450);
    };

    runCycle();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      cancelAnimationFrame(rafId);
    };
  }, [demoRunKey, prefersReducedMotion]);

  // Cycle live delivery receipt steps in Bento Card 02
  useEffect(() => {
    if (prefersReducedMotion) {
      setActiveReceiptStep(2);
      return;
    }
    const id = setInterval(() => {
      setActiveReceiptStep((prev) => (prev + 1) % 3);
    }, 1800);
    return () => clearInterval(id);
  }, [prefersReducedMotion]);

  // Interactive Matrix Loader sandbox runner in Bento Card 01
  useEffect(() => {
    if (!sandboxRunning) return;
    let rafId = 0;
    const start = performance.now();
    const duration = 1800;
    setSandboxProgress(0);

    const step = (now: number) => {
      const pct = Math.min(100, Math.round(((now - start) / duration) * 100));
      setSandboxProgress(pct);
      if (pct < 100) {
        rafId = requestAnimationFrame(step);
      } else {
        setSandboxRunning(false);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [sandboxRunning]);

  const receiptSteps = [
    { label: t.eventCreated, time: '14:22:08', icon: Upload },
    { label: t.eventScanned, time: '14:22:14', icon: QrCode },
    { label: t.eventCompleted, time: '14:22:16', icon: Check },
  ];

  return (
    <div className="space-y-16 sm:space-y-24">
      {/* 1. HERO SPLIT */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center pt-4 sm:pt-8">
        <motion.div
          className="lg:col-span-6 space-y-6"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: EASE_OUT }}
        >
          <h1
            className="font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] leading-[1.06]"
            style={{ fontSize: 'clamp(2.25rem, 4.4vw, 3.75rem)', textWrap: 'balance' }}
          >
            {t.heroHeadline}
          </h1>

          <p className="max-w-xl text-base sm:text-lg leading-relaxed text-[#475569] dark:text-[#94A3B8]">
            {t.heroSubheadline}
          </p>

          <div className="flex flex-wrap items-center gap-3.5 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('send')}
              className="inline-flex min-h-[50px] items-center justify-center gap-2.5 rounded-xl bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white transition-all hover:bg-[#1E40AF] active:scale-[0.98] whitespace-nowrap"
            >
              <span>{t.heroPrimaryCta}</span>
              <ArrowRight className={`h-4 w-4 shrink-0 ${lang === 'ur' ? 'rotate-180' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('scan')}
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#131926] px-5 py-3 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] whitespace-nowrap"
            >
              <ScanLine className="h-4 w-4 shrink-0" />
              <span>{t.heroSecondaryCta}</span>
            </button>

            {!isSignedIn && (
              <button
                type="button"
                onClick={() => onNavigate('auth')}
                className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-[#1D4ED8] dark:text-[#60A5FA] transition-colors hover:bg-[#EFF6FF] dark:hover:bg-[#1E3A8A]/25 whitespace-nowrap"
              >
                <span>{lang === 'ur' ? 'اکاؤنٹ / سائن ان' : 'Sign in / Register'}</span>
              </button>
            )}
          </div>

          <p className="pt-2 text-xs text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
            {t.heroSpecLine}
          </p>
        </motion.div>

        {/* Interactive Animated Phone-to-Phone Beam Stage */}
        <motion.div
          className="lg:col-span-6"
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.75, delay: 0.12, ease: EASE_OUT }}
        >
          <div className="relative overflow-hidden rounded-3xl border border-[#E4E7EC] dark:border-[#232D3F] bg-white/95 dark:bg-[#131926]/95 backdrop-blur-sm p-5 sm:p-8 space-y-5">
            {/* Stylized Animated Hero QR Illustration */}
            <div className="flex flex-col items-center justify-center pb-1">
              <HeroQrIllustration theme={theme} className="h-36 w-36 sm:h-40 sm:w-40" />
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-5">
              {/* Sender Phone Frame */}
              <div className="rounded-2xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#0B0F17] p-3.5 sm:p-4">
                <div className="flex items-center justify-between text-[11px] font-medium text-[#5B6678] dark:text-[#94A3B8]">
                  <span>{t.demoSenderLabel}</span>
                  <Smartphone className="h-3.5 w-3.5" />
                </div>

                <div className="mt-3 flex flex-col items-center justify-center rounded-xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-3.5">
                  <MatrixTransferLoader
                    progress={Math.min(100, heroProgress + 18)}
                    complete={false}
                    size="sm"
                    tone="auto"
                  />
                  <div className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] max-w-full">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[#DC2626] dark:text-[#FCA5A5]" />
                    <span className="truncate">{t.demoPdfName}</span>
                  </div>
                  <div dir="ltr" className="mt-0.5 font-mono text-[10px] text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                    K7M-4PX · 4.2 MB
                  </div>
                </div>
              </div>

              {/* Animated Optical Transfer Beam */}
              <div className="relative flex w-10 sm:w-16 flex-col items-center justify-center">
                <div className="relative h-[2px] w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#232D3F]">
                  {!prefersReducedMotion && (
                    <motion.div
                      className="h-full w-1/2 rounded-full bg-[#1D4ED8] dark:bg-[#60A5FA]"
                      animate={{
                        x: heroComplete ? '100%' : ['-100%', '200%'],
                      }}
                      transition={
                        heroComplete
                          ? { duration: 0.3 }
                          : { duration: 1.0, repeat: Infinity, ease: 'easeInOut' }
                      }
                    />
                  )}
                </div>
                <span dir="ltr" className="mt-2 font-mono text-[10px] font-semibold text-[#1D4ED8] dark:text-[#60A5FA] tabular-nums">
                  {heroProgress}%
                </span>
              </div>

              {/* Receiver Phone Frame */}
              <div className="rounded-2xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#0B0F17] p-3.5 sm:p-4">
                <div className="flex items-center justify-between text-[11px] font-medium text-[#5B6678] dark:text-[#94A3B8]">
                  <span>{t.demoReceiverLabel}</span>
                  <ScanLine className="h-3.5 w-3.5" />
                </div>

                <div className="mt-3 flex flex-col items-center justify-center rounded-xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-3.5">
                  <MatrixTransferLoader
                    progress={heroProgress}
                    complete={heroComplete}
                    size="sm"
                    tone="auto"
                  />
                  <div className="mt-3 text-[11px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate max-w-full">
                    {heroComplete ? t.demoTransferred : t.statusDownloading}
                  </div>
                  <div dir="ltr" className="mt-0.5 font-mono text-[10px] text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                    {((4.2 * heroProgress) / 100).toFixed(1)} / 4.2 MB
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3 pt-4 border-t border-[#EEF0F4] dark:border-[#1E293B]">
              <span className="text-xs text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                {t.demoPdfName} · 4.2 MB
              </span>
              <button
                type="button"
                onClick={() => setDemoRunKey((k) => k + 1)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA] hover:bg-[#EFF6FF] dark:hover:bg-[#1E3A8A]/25 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t.demoTriggerLabel}</span>
              </button>
            </div>
          </div>
        </motion.div>
      </section>

      {/* 2. EDITORIAL VISUAL SHOWCASE + 4-COLUMN SPEC STRIP */}
      <section ref={showcaseRef} className="space-y-6">
        <div className="relative aspect-[16/9] max-h-[440px] w-full overflow-hidden rounded-3xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#E2E8F0] dark:bg-[#131926]">
          {!heroImgError ? (
            <motion.img
              src="/src/assets/images/hero_phones_transfer_1798732700902.jpg"
              alt="Two smartphones side by side demonstrating instant QR file transfer"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgError(true)}
              style={prefersReducedMotion ? undefined : { scale: showcaseScale, y: showcaseY }}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1E293B] to-[#0F172A] text-white">
              <QrCode className="h-16 w-16 opacity-30" />
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
            <p className="max-w-lg text-sm sm:text-base font-medium leading-relaxed text-white">
              {t.photoShowcaseCaption}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 pt-2 border-b border-[#E4E7EC] dark:border-[#1E293B] pb-8">
          {[
            { value: '50 MB', label: t.specMaxSizeLabel },
            { value: '10m–24h', label: t.specExpiryLabel },
            { value: '0', label: t.specAccountsLabel },
            { value: 'Live', label: t.specSyncLabel },
          ].map((stat, idx) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.45, delay: idx * 0.06, ease: EASE_OUT }}
            >
              <div dir="ltr" className="font-mono text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] tabular-nums">
                {stat.value}
              </div>
              <div className="mt-1 text-xs text-[#5B6678] dark:text-[#94A3B8]">{stat.label}</div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 3. ASYMMETRIC BENTO CAPABILITIES */}
      <section className="space-y-8">
        <motion.div
          className="max-w-2xl"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.5, ease: EASE_OUT }}
        >
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]" style={{ textWrap: 'balance' }}>
            {t.bentoTitle}
          </h2>
          <p className="mt-2 text-sm sm:text-base text-[#5B6678] dark:text-[#94A3B8]">
            {t.bentoSubtitle}
          </p>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* 01. Interactive Matrix Loader Playground (col-span-2) */}
          <motion.div
            className="lg:col-span-2 rounded-3xl border border-[#E4E7EC] dark:border-[#232D3F] bg-white dark:bg-[#131926] p-6 sm:p-8 flex flex-col justify-between gap-6"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, ease: EASE_OUT }}
          >
            <div>
              <h3 className="text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {t.cap1Title}
              </h3>
              <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-[#5B6678] dark:text-[#94A3B8]">
                {t.cap1Desc}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-6 rounded-2xl bg-[#F8FAFC] dark:bg-[#0B0F17] p-5 border border-[#EEF0F4] dark:border-[#1E293B]">
              <div className="shrink-0">
                <MatrixTransferLoader
                  progress={sandboxProgress}
                  complete={sandboxProgress >= 100}
                  size="lg"
                  tone="auto"
                />
              </div>

              <div className="w-full flex-1 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span dir="ltr" className="font-mono text-2xl font-bold text-[#0F172A] dark:text-[#F1F5F9] tabular-nums">
                    {String(sandboxProgress).padStart(3, '0')}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setSandboxRunning(true)}
                    disabled={sandboxRunning}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60 whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>{t.cap1Replay}</span>
                  </button>
                </div>

                <input
                  type="range"
                  min={0}
                  max={100}
                  value={sandboxProgress}
                  onChange={(e) => {
                    setSandboxRunning(false);
                    setSandboxProgress(Number(e.target.value));
                  }}
                  aria-label="Matrix loader progress"
                  className="w-full accent-[#1D4ED8] cursor-pointer"
                />
              </div>
            </div>
          </motion.div>

          {/* 02. Live Delivery Receipt (col-span-1) */}
          <motion.div
            className="rounded-3xl border border-[#E4E7EC] dark:border-[#232D3F] bg-white dark:bg-[#131926] p-6 sm:p-8 flex flex-col justify-between gap-6"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, delay: 0.08, ease: EASE_OUT }}
          >
            <div>
              <h3 className="text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {t.cap2Title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#5B6678] dark:text-[#94A3B8]">
                {t.cap2Desc}
              </p>
            </div>

            <ul className="space-y-3">
              {receiptSteps.map((step, i) => {
                const Icon = step.icon;
                const active = i <= activeReceiptStep;
                return (
                  <li
                    key={step.label}
                    className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs transition-all duration-300 ${
                      active
                        ? 'bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 text-[#0F172A] dark:text-[#F1F5F9]'
                        : 'bg-[#F8FAFC] dark:bg-[#0B0F17] text-[#64748B] dark:text-[#64748B]'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium truncate">
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 ${
                          i === 2 && active
                            ? 'text-[#047857] dark:text-[#6EE7B7]'
                            : active
                              ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
                              : ''
                        }`}
                      />
                      <span className="truncate">{step.label}</span>
                    </span>
                    <span dir="ltr" className="font-mono text-[10px] shrink-0 tabular-nums">
                      {step.time}
                    </span>
                  </li>
                );
              })}
            </ul>
          </motion.div>

          {/* 03. Auto-Expiring Privacy (col-span-1) */}
          <motion.div
            className="rounded-3xl border border-[#E4E7EC] dark:border-[#232D3F] bg-white dark:bg-[#131926] p-6 sm:p-8 flex flex-col justify-between gap-6"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, ease: EASE_OUT }}
          >
            <div>
              <h3 className="text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {t.cap3Title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#5B6678] dark:text-[#94A3B8]">
                {t.cap3Desc}
              </p>
            </div>

            <div className="flex items-center gap-4 rounded-2xl bg-[#F8FAFC] dark:bg-[#0B0F17] p-4 border border-[#EEF0F4] dark:border-[#1E293B]">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {t.oneTimeLabel}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                  <Clock className="h-3 w-3 shrink-0" />
                  <span>15 · 30 · 60 {t.minutes}</span>
                </div>
              </div>
            </div>
          </motion.div>

          {/* 04. Dual-Phone Desk Photography (col-span-2) */}
          <motion.div
            className="lg:col-span-2 overflow-hidden rounded-3xl border border-[#E4E7EC] dark:border-[#232D3F] bg-white dark:bg-[#131926] grid grid-cols-1 md:grid-cols-2 items-stretch"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, delay: 0.08, ease: EASE_OUT }}
          >
            <div className="p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div>
                <h3 className="text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {t.cap4Title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5B6678] dark:text-[#94A3B8]">
                  {t.cap4Desc}
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate('scan')}
                  className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline"
                >
                  <span>{t.heroSecondaryCta}</span>
                  <ArrowRight className={`h-4 w-4 ${lang === 'ur' ? 'rotate-180' : ''}`} />
                </button>
              </div>
            </div>

            <div className="relative min-h-[220px] md:min-h-full bg-[#E2E8F0] dark:bg-[#0B0F17]">
              {!deskImgError ? (
                <img
                  src="/src/assets/images/workflow_pdf_desk_1798732700684.jpg"
                  alt="Scanning a screen with a smartphone on a stone desk"
                  referrerPolicy="no-referrer"
                  onError={() => setDeskImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#0F172A] text-white">
                  <ScanLine className="h-12 w-12 opacity-30" />
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </section>

      {/* 4. CONVERSION BLOCK */}
      <motion.section
        className="rounded-3xl bg-[#0F172A] dark:bg-[#131926] border border-[#1E293B] dark:border-[#232D3F] px-6 py-12 sm:px-12 sm:py-16 text-center"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.55, ease: EASE_OUT }}
      >
        <h2
          className="mx-auto max-w-xl text-2xl sm:text-3xl font-bold tracking-tight text-white"
          style={{ textWrap: 'balance' }}
        >
          {t.ctaHeading}
        </h2>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#CBD5E1]">
          {t.ctaSubheading}
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
          <button
            type="button"
            onClick={() => onNavigate('send')}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] active:scale-[0.98] whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            <span>{t.heroPrimaryCta}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('scan')}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/10 whitespace-nowrap"
          >
            <ScanLine className="h-4 w-4" />
            <span>{t.heroSecondaryCta}</span>
          </button>
        </div>
      </motion.section>

      {/* 5. QUIET FOOTER */}
      <footer className="flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-[#E4E7EC] dark:border-[#1E293B] pt-8 pb-2 text-xs text-[#5B6678] dark:text-[#94A3B8]">
        <div className="flex items-center gap-2.5">
          <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{t.appName}</span>
          <span aria-hidden="true">·</span>
          <span>{t.footerPrivacy}</span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-5">
          <button type="button" onClick={() => onNavigate('send')} className="hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors">
            {t.navSend}
          </button>
          <button type="button" onClick={() => onNavigate('scan')} className="hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors">
            {t.navScan}
          </button>
          <button type="button" onClick={() => onNavigate('history')} className="hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors">
            {t.navHistory}
          </button>
          <button type="button" onClick={onToggleLang} className="hover:text-[#0F172A] dark:hover:text-[#F1F5F9] transition-colors">
            {t.switchLangLabel}
          </button>
          <button
            type="button"
            onClick={onReplayBoot}
            className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{t.replayIntro}</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
