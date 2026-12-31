import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  History,
  Home,
  Languages,
  Moon,
  QrCode,
  ScanLine,
  Shield,
  Sun,
  Upload,
  User,
} from 'lucide-react';
import { COPY } from './lib/i18n.ts';
import { extractTransferCode, formatBytes, formatRelativeTime } from './lib/format.ts';
import { extractKeyFromInput } from './lib/e2ee.ts';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { InstallAppBanner } from './components/InstallAppBanner.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { FileTypeIcon } from './components/FileTypeIcon.tsx';
import { BootMatrixLoader } from './components/MatrixLoader.tsx';
import { AmbientBackground } from './components/AmbientBackground.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { SendView } from './components/SendView.tsx';
import { ScanView } from './components/ScanView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { AuthPopupModal, AuthView } from './components/AuthView.tsx';
import { AdminPanel } from './components/AdminPanel.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { DEFAULT_QR_DESIGN } from './components/StyledQrCode.tsx';
import type { QrDesignConfig } from './components/StyledQrCode.tsx';
import type {
  ActiveTab,
  AuthPublicStatus,
  AuthUser,
  HistoryItem,
  Language,
  ThemeMode,
  TransferInfo,
} from './types.ts';

const STORAGE_KEYS = {
  lang: 'qrdrop_lang_v2',
  theme: 'qrdrop_theme',
  history: 'qrdrop_history',
  qrDesign: 'qrdrop_qr_design',
};

function readInitialQrDesign(): QrDesignConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.qrDesign);
    if (!raw) return DEFAULT_QR_DESIGN;
    const parsed = JSON.parse(raw) as Partial<QrDesignConfig>;
    return {
      shape: parsed.shape || DEFAULT_QR_DESIGN.shape,
      eye: parsed.eye || DEFAULT_QR_DESIGN.eye,
      paletteId: parsed.paletteId || DEFAULT_QR_DESIGN.paletteId,
      centerLogo: parsed.centerLogo || DEFAULT_QR_DESIGN.centerLogo,
    };
  } catch {
    return DEFAULT_QR_DESIGN;
  }
}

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

function readReceiveKeyFromHash(): string | null {
  try {
    if (!window.location.hash) return null;
    return extractKeyFromInput(window.location.hash);
  } catch {
    return null;
  }
}

export default function App() {
  const [lang, setLang] = useState<Language>(readInitialLang);
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);
  const [history, setHistory] = useState<HistoryItem[]>(readInitialHistory);
  const [qrDesign, setQrDesign] = useState<QrDesignConfig>(readInitialQrDesign);

  // Auth state held strictly in memory (never written to localStorage/sessionStorage)
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthPublicStatus | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [pendingReceiveCode, setPendingReceiveCode] = useState<string | null>(() =>
    readReceiveParamFromUrl(),
  );
  const [pendingReceiveKey, setPendingReceiveKey] = useState<string | null>(() =>
    readReceiveKeyFromHash(),
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    readReceiveParamFromUrl() ? 'scan' : 'home',
  );
  const [showBoot, setShowBoot] = useState<boolean>(() => !readReceiveParamFromUrl());

  const [activeTransfer, setActiveTransfer] = useState<TransferInfo | null>(null);
  const [activeDeleteToken, setActiveDeleteToken] = useState<string | null>(null);
  // E2EE key & original filename kept strictly in React memory (never persisted on server or localStorage)
  const [activeEncryptionKey, setActiveEncryptionKey] = useState<string | null>(null);
  const [activeLocalDisplayName, setActiveLocalDisplayName] = useState<string | null>(null);

  const t = COPY[lang];
  const isUr = lang === 'ur';

  const fetchAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status');
      if (res.ok) {
        const data = (await res.json()) as AuthPublicStatus;
        setAuthStatus(data);
      }
    } catch {
      // Ignore transient error
    }
  }, []);

  useEffect(() => {
    fetchAuthStatus();
  }, [fetchAuthStatus]);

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

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.qrDesign, JSON.stringify(qrDesign));
    } catch {
      // Ignore storage errors
    }
  }, [qrDesign]);

  const handleConsumeInitialCode = useCallback(() => {
    setPendingReceiveCode(null);
    setPendingReceiveKey(null);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('receive') || url.searchParams.has('code') || url.hash.includes('k=')) {
        url.searchParams.delete('receive');
        url.searchParams.delete('code');
        url.hash = '';
        window.history.replaceState({}, '', url.pathname + url.search);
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

  const handleTransferCreated = useCallback(
    (
      transfer: TransferInfo,
      deleteToken: string,
      encryptionKey?: string | null,
      localDisplayName?: string | null,
    ) => {
      setActiveTransfer(transfer);
      setActiveDeleteToken(deleteToken);
      setActiveEncryptionKey(encryptionKey ?? null);
      setActiveLocalDisplayName(localDisplayName ?? null);
    },
    [],
  );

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
    setActiveEncryptionKey(null);
    setActiveLocalDisplayName(null);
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
          setActiveEncryptionKey(null);
          setActiveLocalDisplayName(null);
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
    if (tab === 'auth') {
      setAuthModalOpen(true);
      return;
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleAuthSuccess = useCallback((user: AuthUser, token: string) => {
    setAuthUser(user);
    setAuthToken(token);
    setAuthModalOpen(false);
    if (user.role === 'admin') {
      setActiveTab('admin');
    } else {
      setActiveTab('send');
    }
  }, []);

  const handleUserUpdated = useCallback((updated: AuthUser) => {
    setAuthUser(updated);
  }, []);

  const handleLogout = useCallback(() => {
    setAuthUser(null);
    setAuthToken(null);
    setActiveTab((prev) => (prev === 'admin' ? 'home' : prev));
  }, []);

  const handleToggleLang = useCallback(() => {
    setLang((prev) => (prev === 'ur' ? 'en' : 'ur'));
  }, []);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const handleReplayBoot = useCallback(() => {
    window.scrollTo({ top: 0 });
    setShowBoot(true);
  }, []);

  const handleBootComplete = useCallback((mode?: 'natural' | 'skip') => {
    setShowBoot(false);
    if (mode === 'natural') {
      setActiveTab('scan');
    }
  }, []);

  const recentSidebarItems = history.slice(0, 4);

  const desktopNavItems: { id: ActiveTab; label: string }[] = [
    { id: 'home', label: t.navHome },
    { id: 'send', label: t.navSend },
    { id: 'scan', label: t.navScan },
    { id: 'history', label: t.navHistory },
    ...(authUser
      ? [
          { id: 'dashboard' as ActiveTab, label: t.navDashboard },
          authUser.role === 'admin'
            ? { id: 'admin' as ActiveTab, label: isUr ? 'ایڈمن' : 'Admin' }
            : { id: 'auth' as ActiveTab, label: authUser.name.split(' ')[0] },
        ]
      : []),
  ];

  const announcement = authStatus?.settings.maintenanceNotice?.trim();

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen bg-[#F7F8FA] dark:bg-[#0B0F17] text-[#0F172A] dark:text-[#F1F5F9] transition-colors">
        <AmbientBackground theme={theme} />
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
              {desktopNavItems.map((item) => {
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

            {/* Zone 3: Always-visible Install App action (hides once running standalone) */}
            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton t={t} lang={lang} />
            </div>
          </div>
        </header>

        <main className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 pt-4 sm:pt-6 pb-36 lg:pb-16">
          {/* Admin-configured announcement banner */}
          {announcement && (
            <div
              role="status"
              className="mb-4 rounded-2xl border border-[#FCD34D]/60 dark:border-[#78350F] bg-[#FEF3C7]/70 dark:bg-[#78350F]/25 px-4 py-2.5 text-xs font-medium text-[#92400E] dark:text-[#FCD34D]"
            >
              {announcement}
            </div>
          )}

          {/* Compact workspace utility row (Language, Account shortcut, Theme toggle) */}
          <div className="mb-5 flex items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-[#5B6678] dark:text-[#94A3B8] truncate">
              {t.tagline}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              {authUser && (
                <button
                  type="button"
                  onClick={() => handleNavigate('auth')}
                  className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-white dark:bg-[#131926] px-3 py-1.5 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] whitespace-nowrap"
                >
                  {authUser.role === 'admin' ? (
                    <Shield className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
                  ) : (
                    <User className="h-3.5 w-3.5" />
                  )}
                  <span className="max-w-[110px] truncate">{authUser.name}</span>
                </button>
              )}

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
                  theme={theme}
                  isSignedIn={Boolean(authUser)}
                  onNavigate={handleNavigate}
                  onReplayBoot={handleReplayBoot}
                  onToggleLang={handleToggleLang}
                />
              </motion.div>
            ) : activeTab === 'admin' && authUser?.role === 'admin' && authToken ? (
              <motion.div
                key="tab-admin"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                <AdminPanel
                  lang={lang}
                  currentUser={authUser}
                  authToken={authToken}
                  onSettingsChanged={fetchAuthStatus}
                />
              </motion.div>
            ) : activeTab === 'dashboard' ? (
              <motion.div
                key="tab-dashboard"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                <AnalyticsView
                  lang={lang}
                  authUser={authUser}
                  authToken={authToken}
                  onOpenAuth={() => setAuthModalOpen(true)}
                />
              </motion.div>
            ) : activeTab === 'auth' || (activeTab === 'admin' && authUser?.role !== 'admin') ? (
              <motion.div
                key="tab-auth"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="max-w-xl mx-auto"
              >
                <AuthView
                  lang={lang}
                  user={authUser}
                  authStatus={authStatus}
                  authToken={authToken}
                  onAuthSuccess={handleAuthSuccess}
                  onUserUpdated={handleUserUpdated}
                  onLogout={handleLogout}
                  onOpenAdmin={() => handleNavigate('admin')}
                  onOpenDashboard={() => handleNavigate('dashboard')}
                  onRefreshStatus={fetchAuthStatus}
                  theme={theme}
                  onToggleTheme={handleToggleTheme}
                  onToggleLang={handleToggleLang}
                  qrDesign={qrDesign}
                  onChangeQrDesign={setQrDesign}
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
                <div className="min-w-0">
                  {activeTab === 'send' && (
                    <SendView
                      t={t}
                      lang={lang}
                      activeTransfer={activeTransfer}
                      activeDeleteToken={activeDeleteToken}
                      activeEncryptionKey={activeEncryptionKey}
                      activeLocalDisplayName={activeLocalDisplayName}
                      authToken={authToken}
                      systemSettings={authStatus?.settings ?? null}
                      qrDesign={qrDesign}
                      onChangeQrDesign={setQrDesign}
                      onTransferCreated={handleTransferCreated}
                      onTransferUpdated={handleTransferUpdated}
                      onClearActive={handleClearActive}
                      onRecordHistory={handleRecordHistory}
                      onOpenAuth={() => handleNavigate('auth')}
                    />
                  )}

                  {activeTab === 'scan' && (
                    <ScanView
                      t={t}
                      initialCode={pendingReceiveCode}
                      initialKey={pendingReceiveKey}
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
                      <div className="flex items-center gap-3">
                        {authUser && (
                          <button
                            type="button"
                            onClick={() => handleNavigate('dashboard')}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:text-[#1D4ED8] dark:hover:text-[#60A5FA] whitespace-nowrap"
                          >
                            <BarChart3 className="h-3.5 w-3.5" />
                            <span>{t.navDashboard}</span>
                          </button>
                        )}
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
          <div className={`grid ${authUser ? 'grid-cols-5' : 'grid-cols-4'} h-[62px] items-center`}>
            {([
              { id: 'home', label: t.navHome, icon: Home },
              { id: 'send', label: t.navSend, icon: Upload },
              { id: 'scan', label: t.navScan, icon: ScanLine },
              { id: 'history', label: t.navHistory, icon: History },
              ...(authUser
                ? [
                    authUser.role === 'admin'
                      ? { id: 'admin' as ActiveTab, label: isUr ? 'ایڈمن' : 'Admin', icon: Shield }
                      : { id: 'auth' as ActiveTab, label: isUr ? 'اکاؤنٹ' : 'Account', icon: User },
                  ]
                : []),
            ] as { id: ActiveTab; label: string; icon: typeof Home }[]).map((tab) => {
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
                  <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.4 : 1.9} />
                  <span className="text-[10px] font-semibold leading-none whitespace-nowrap">
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        <AuthPopupModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          lang={lang}
          user={authUser}
          authStatus={authStatus}
          authToken={authToken}
          onAuthSuccess={handleAuthSuccess}
          onUserUpdated={handleUserUpdated}
          onLogout={handleLogout}
          onOpenAdmin={() => {
            setAuthModalOpen(false);
            handleNavigate('admin');
          }}
          onOpenDashboard={() => {
            setAuthModalOpen(false);
            handleNavigate('dashboard');
          }}
          onRefreshStatus={fetchAuthStatus}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onToggleLang={handleToggleLang}
          qrDesign={qrDesign}
          onChangeQrDesign={setQrDesign}
        />

        <InstallAppBanner lang={lang} />
        <OfflineIndicator t={t} />
      </div>
    </MotionConfig>
  );
}
