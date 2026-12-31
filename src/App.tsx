import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowUpRight,
  History,
  Home,
  Languages,
  Moon,
  QrCode,
  ScanLine,
  Sun,
  Upload,
} from 'lucide-react';
import { COPY } from './lib/i18n.ts';
import { extractTransferCode, formatBytes, formatRelativeTime } from './lib/format.ts';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { FileTypeIcon } from './components/FileTypeIcon.tsx';
import { BootMatrixLoader } from './components/MatrixLoader.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { SendView } from './components/SendView.tsx';
import { ScanView } from './components/ScanView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { usePWAInstall } from './hooks/usePWAInstall.ts';
import type { ActiveTab, HistoryItem, Language, ThemeMode, TransferInfo } from './types.ts';

const STORAGE_KEYS = {
  lang: 'qrdrop_lang_v2',
  theme: 'qrdrop_theme',
  history: 'qrdrop_history',
};

function readInitialLang(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.lang);
    if (saved === 'en' || saved === 'ur') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'en';
}

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.theme);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

function readInitialHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.history);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.slice(0, 40) as HistoryItem[];
    }
  } catch {
    // Ignore corrupt local history
  }
  return [];
}

function readReceiveParamFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('receive') || params.get('code');
    if (raw) return extractTransferCode(raw);
  } catch {
    // Ignore URL errors
  }
  return null;
}

export default function App() {
  const [lang, setLang] = useState<Language>(readInitialLang);
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [history, setHistory] = useState<HistoryItem[]>(readInitialHistory);
  const { isInstallable, isIOS, isInstalled } = usePWAInstall();

  const [pendingReceiveCode, setPendingReceiveCode] = useState<string | null>(() =>
    readReceiveParamFromUrl(),
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    readReceiveParamFromUrl() ? 'scan' : 'home',
  );

  // Show the unique QR Matrix bootloader on initial app visit (skip when jumping in from a scanned QR link)
  const [showBoot, setShowBoot] = useState<boolean>(() => !readReceiveParamFromUrl());

  const [activeTransfer, setActiveTransfer] = useState<TransferInfo | null>(null);
  const [activeDeleteToken, setActiveDeleteToken] = useState<string | null>(null);

  const t = COPY[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(STORAGE_KEYS.lang, lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history.slice(0, 40)));
    } catch {
      // Ignore storage errors
    }
  }, [history]);

  const handleConsumeInitialCode = useCallback(() => {
    setPendingReceiveCode(null);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('receive') || url.searchParams.has('code')) {
        url.searchParams.delete('receive');
        url.searchParams.delete('code');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // Ignore history API issues
    }
  }, []);

  const handleRecordHistory = useCallback((item: HistoryItem) => {
    setHistory((prev) => {
      const withoutDup = prev.filter((x) => x.id !== item.id);
      return [item, ...withoutDup].slice(0, 40);
    });
  }, []);

  const handleTransferCreated = useCallback((transfer: TransferInfo, deleteToken: string) => {
    setActiveTransfer(transfer);
    setActiveDeleteToken(deleteToken);
  }, []);

  const handleTransferUpdated = useCallback((transfer: TransferInfo) => {
    setActiveTransfer((prev) => (prev && prev.code === transfer.code ? transfer : prev));
    if (transfer.status === 'completed' || transfer.status === 'deleted' || transfer.status === 'expired') {
      setHistory((prev) =>
        prev.map((item) =>
          item.direction === 'sent' && item.code === transfer.code
            ? {
                ...item,
                status: transfer.status === 'completed' ? 'completed' : transfer.status === 'deleted' ? 'deleted' : 'expired',
                peerDevice: transfer.lastReceiverDevice || item.peerDevice,
              }
            : item,
        ),
      );
    }
  }, []);

  const handleClearActive = useCallback(() => {
    setActiveTransfer(null);
    setActiveDeleteToken(null);
  }, []);

  const handleOpenFromHistory = useCallback(
    async (code: string, direction: 'sent' | 'received', deleteToken?: string) => {
      if (direction === 'received') {
        setPendingReceiveCode(code);
        setActiveTab('scan');
        return;
      }

      try {
        const res = await fetch(`/api/transfers/${encodeURIComponent(code)}`);
        if (res.ok) {
          const data = (await res.json()) as { transfer: TransferInfo };
          setActiveTransfer(data.transfer);
          setActiveDeleteToken(deleteToken || null);
          setActiveTab('send');
        }
      } catch {
        // Ignore network error
      }
    },
    [],
  );

  const handleClearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  const handleNavigate = useCallback((tab: ActiveTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleReplayBoot = useCallback(() => {
    window.scrollTo({ top: 0 });
    setShowBoot(true);
  }, []);

  const handleBootComplete = useCallback(() => {
    setShowBoot(false);
  }, []);

  const recentSidebarItems = history.slice(0, 4);
  const hasInstallButton = !isInstalled && (isInstallable || isIOS);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F7F8FA] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9] transition-colors">
        {/* Unique QR Matrix Bootloader Overlay */}
        <BootMatrixLoader
          visible={showBoot}
          onComplete={handleBootComplete}
          labelCalibrating={t.bootCalibrating}
          labelReady={t.bootReady}
          skipLabel={t.bootSkip}
          brandName={t.appName}
        />

        {/* Compact Top Navigation Bar (3-zone contract) */}
        <header className="sticky top-0 z-30 h-[56px] lg:h-[64px] border-b border-[#E4E7EC] dark:border-[#1E293B] bg-white/90 dark:bg-[#0B0F17]/90 backdrop-blur-md">
          <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
            {/* Zone 1: Brand wordmark */}
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] whitespace-nowrap shrink-0"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1D4ED8] text-white">
                <QrCode className="h-4 w-4" />
              </span>
              <span>{t.appName}</span>
            </button>

            {/* Zone 2: Desktop primary nav links */}
            <nav className="hidden lg:flex items-center gap-7 text-sm font-medium">
              {([
                { id: 'home', label: t.navHome },
                { id: 'send', label: t.navSend },
                { id: 'scan', label: t.navScan },
                { id: 'history', label: t.navHistory },
              ] as const).map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`relative py-2 whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'text-[#1D4ED8] dark:text-[#60A5FA] font-semibold'
                        : 'text-[#5B6678] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                    }`}
                  >
                    {item.label}
                    {active && (
                      <motion.span
                        layoutId="header-active-underline"
                        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-[#1D4ED8] dark:bg-[#60A5FA]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: Single primary action */}
            <div className="flex items-center gap-2 shrink-0">
              {hasInstallButton ? (
                <PWAInstallButton t={t} />
              ) : activeTab === 'home' ? (
                <button
                  type="button"
                  onClick={() => handleNavigate('send')}
                  className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap shrink-0 rounded-xl bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] active:scale-[0.98]"
                >
                  <span>{t.navSend}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleReplayBoot}
                  className="inline-flex min-h-[40px] items-center whitespace-nowrap shrink-0 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] px-3.5 py-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
                >
                  {t.replayIntro}
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Canvas */}
        <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-4 sm:pt-6 pb-24 lg:pb-12">
          {/* Compact workspace utility row (Language & Theme toggles) */}
          <div className="mb-5 flex items-center justify-between gap-4">
            <p className="text-xs sm:text-sm text-[#5B6678] dark:text-[#94A3B8] truncate">
              {t.tagline}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setLang((prev) => (prev === 'ur' ? 'en' : 'ur'))}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-white dark:bg-[#131926] px-3 py-1.5 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] whitespace-nowrap shrink-0"
                aria-label="Toggle language"
              >
                <Languages className="h-3.5 w-3.5 shrink-0" />
                <span>{t.switchLangLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-white dark:bg-[#131926] text-[#334155] dark:text-[#CBD5E1] transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] shrink-0"
                aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <AnimatePresence mode="wait">
            {activeTab === 'home' ? (
              <motion.div
                key="tab-home"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              >
                <LandingPage
                  t={t}
                  lang={lang}
                  onNavigate={handleNavigate}
                  onReplayBoot={handleReplayBoot}
                  onToggleLang={() => setLang((prev) => (prev === 'ur' ? 'en' : 'ur'))}
                />
              </motion.div>
            ) : (
              <motion.div
                key={`tab-${activeTab}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start"
              >
                {/* Primary Workspace Column */}
                <div className="min-w-0">
                  {activeTab === 'send' && (
                    <SendView
                      t={t}
                      lang={lang}
                      activeTransfer={activeTransfer}
                      activeDeleteToken={activeDeleteToken}
                      onTransferCreated={handleTransferCreated}
                      onTransferUpdated={handleTransferUpdated}
                      onClearActive={handleClearActive}
                      onRecordHistory={handleRecordHistory}
                    />
                  )}

                  {activeTab === 'scan' && (
                    <ScanView
                      t={t}
                      initialCode={pendingReceiveCode}
                      onConsumeInitialCode={handleConsumeInitialCode}
                      onRecordHistory={handleRecordHistory}
                    />
                  )}

                  {activeTab === 'history' && (
                    <HistoryView
                      t={t}
                      lang={lang}
                      items={history}
                      onOpenCode={handleOpenFromHistory}
                      onClearHistory={handleClearHistory}
                    />
                  )}
                </div>

                {/* Desktop / Tablet Secondary Column */}
                <aside className="hidden lg:flex flex-col gap-5 sticky top-[88px]">
                  <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-6">
                    <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {t.howItWorksTitle}
                    </h2>
                    <ol className="mt-4 space-y-4">
                      {[
                        { title: t.step1Title, desc: t.step1Desc },
                        { title: t.step2Title, desc: t.step2Desc },
                        { title: t.step3Title, desc: t.step3Desc },
                      ].map((step) => (
                        <li key={step.title} className="space-y-0.5">
                          <div className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                            {step.title}
                          </div>
                          <p className="text-xs leading-relaxed text-[#5B6678] dark:text-[#94A3B8]">
                            {step.desc}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-6">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        {t.recentSidebarTitle}
                      </h2>
                      {history.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleNavigate('history')}
                          className="text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline whitespace-nowrap"
                        >
                          {t.viewAllHistory}
                        </button>
                      )}
                    </div>

                    {recentSidebarItems.length === 0 ? (
                      <p className="mt-3 text-xs leading-relaxed text-[#5B6678] dark:text-[#94A3B8]">
                        {t.historyEmptyDesc}
                      </p>
                    ) : (
                      <ul className="mt-3 divide-y divide-[#EEF0F4] dark:divide-[#1E293B]">
                        {recentSidebarItems.map((item) => (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => handleOpenFromHistory(item.code, item.direction, item.deleteToken)}
                              className="flex w-full items-center gap-3 py-2.5 text-start transition-colors hover:opacity-80"
                            >
                              <FileTypeIcon mimeType={item.mimeType} fileName={item.fileName} size="sm" />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                                  {item.fileName}
                                </div>
                                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                                  {item.direction === 'sent' ? (
                                    <ArrowUpRight className="h-3 w-3 shrink-0 text-[#1D4ED8] dark:text-[#60A5FA]" />
                                  ) : (
                                    <ArrowDownLeft className="h-3 w-3 shrink-0 text-[#047857] dark:text-[#6EE7B7]" />
                                  )}
                                  <span>{formatBytes(item.size)}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">{formatRelativeTime(item.timestamp, lang)}</span>
                                </div>
                              </div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </aside>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Mobile Fixed Bottom Tab Bar (Thumb-Zone Ergonomics) */}
        <nav
          aria-label="Primary"
          className="fixed bottom-0 left-0 right-0 z-40 lg:hidden border-t border-[#E4E7EC] dark:border-[#1E293B] bg-white/95 dark:bg-[#0B0F17]/95 backdrop-blur-md pb-safe"
        >
          <div className="grid grid-cols-4 h-[62px] items-center">
            {([
              { id: 'home', label: t.navHome, icon: Home },
              { id: 'send', label: t.navSend, icon: Upload },
              { id: 'scan', label: t.navScan, icon: ScanLine },
              { id: 'history', label: t.navHistory, icon: History },
            ] as const).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleNavigate(tab.id)}
                  className={`flex min-h-[48px] flex-col items-center justify-center gap-1 transition-colors ${
                    active
                      ? 'text-[#1D4ED8] dark:text-[#60A5FA]'
                      : 'text-[#5B6678] dark:text-[#94A3B8]'
                  }`}
                >
                  <Icon className="h-[20px] w-[20px]" strokeWidth={active ? 2.4 : 1.9} />
                  <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        <OfflineIndicator t={t} />
      </div>
    </MotionConfig>
  );
}
