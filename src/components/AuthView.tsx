import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BadgeCheck,
  BarChart3,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Languages,
  Loader2,
  LogOut,
  Mail,
  Moon,
  Palette,
  Settings,
  Shield,
  Sun,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { QrDesignerControls } from './StyledQrCode.tsx';
import type { QrDesignConfig } from './StyledQrCode.tsx';
import type { AuthPublicStatus, AuthUser, Language, ThemeMode } from '../types.ts';

type EmailCheckStatus = 'idle' | 'checking' | 'invalid' | 'admin' | 'verified' | 'new';

interface EmailCheckResult {
  status: EmailCheckStatus;
  needsPasswordSetup: boolean;
  name?: string;
}

interface AuthFormProps {
  lang: Language;
  user: AuthUser | null;
  authStatus: AuthPublicStatus | null;
  authToken: string | null;
  onAuthSuccess: (user: AuthUser, token: string) => void;
  onUserUpdated?: (user: AuthUser) => void;
  onLogout: () => void;
  onOpenAdmin: () => void;
  onOpenDashboard?: () => void;
  onRefreshStatus: () => void;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onToggleLang?: () => void;
  qrDesign?: QrDesignConfig;
  onChangeQrDesign?: (next: QrDesignConfig) => void;
  onClose?: () => void;
}

export function AuthModalContent({
  lang,
  user,
  authStatus,
  authToken,
  onAuthSuccess,
  onUserUpdated,
  onLogout,
  onOpenAdmin,
  onOpenDashboard,
  onRefreshStatus,
  theme,
  onToggleTheme,
  onToggleLang,
  qrDesign,
  onChangeQrDesign,
  onClose,
}: AuthFormProps) {
  const isUr = lang === 'ur';

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Settings state (signed-in profile)
  const [editName, setEditName] = useState(user?.name ?? '');
  const [savingName, setSavingName] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showQrSettings, setShowQrSettings] = useState(false);

  useEffect(() => {
    setEditName(user?.name ?? '');
    setNameFeedback(null);
  }, [user?.id, user?.name]);

  const [checkResult, setCheckResult] = useState<EmailCheckResult>({
    status: 'idle',
    needsPasswordSetup: false,
  });

  // Live debounced email status detection as the user types
  useEffect(() => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      setCheckResult({ status: 'idle', needsPasswordSetup: false });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setCheckResult({ status: 'invalid', needsPasswordSetup: false });
      return;
    }

    let cancelled = false;
    setCheckResult((prev) => ({ ...prev, status: 'checking' }));

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/auth/check-email?email=${encodeURIComponent(trimmed)}`,
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          status: 'invalid' | 'admin' | 'verified' | 'new';
          needsPasswordSetup: boolean;
          name?: string;
        };
        if (!cancelled) {
          setCheckResult({
            status: data.status,
            needsPasswordSetup: Boolean(data.needsPasswordSetup),
            name: data.name,
          });
        }
      } catch {
        if (!cancelled) {
          setCheckResult({ status: 'idle', needsPasswordSetup: false });
        }
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [email]);

  const errorText = (code: string): string => {
    switch (code) {
      case 'INVALID_EMAIL':
        return isUr ? 'براہ کرم درست ای میل درج کریں۔' : 'Please enter a valid email address.';
      case 'INVALID_NAME':
        return isUr ? 'براہ کرم کم از کم 2 حروف کا نام درج کریں۔' : 'Name must be at least 2 characters.';
      case 'WEAK_PASSWORD':
        return checkResult.status === 'admin' && checkResult.needsPasswordSetup
          ? isUr
            ? 'ایڈمن پاس ورڈ کم از کم 8 حروف کا ہونا چاہیے۔'
            : 'Admin password must be at least 8 characters.'
          : isUr
            ? 'پاس ورڈ کم از کم 6 حروف کا ہونا چاہیے۔'
            : 'Password must be at least 6 characters.';
      case 'EMAIL_EXISTS':
        return isUr ? 'یہ ای میل پہلے سے رجسٹرڈ ہے۔' : 'This email is already registered.';
      case 'INVALID_CREDENTIALS':
        return isUr ? 'ای میل یا پاس ورڈ غلط ہے۔' : 'Incorrect email or password.';
      case 'ACCOUNT_SUSPENDED':
        return isUr ? 'آپ کا اکاؤنٹ معطل کر دیا گیا ہے۔' : 'This account has been suspended by an administrator.';
      case 'NOT_ADMIN_EMAIL':
        return isUr ? 'یہ ایڈمن ای میل نہیں ہے۔' : 'This email is not authorized as administrator.';
      case 'ADMIN_ALREADY_CONFIGURED':
        return isUr ? 'پاس ورڈ پہلے سے محفوظ ہے۔ براہ کرم لاگ ان کریں۔' : 'Password already set. Please sign in.';
      case 'GUEST_DISABLED':
        return isUr ? 'ڈیمو گیسٹ لاگ ان بند ہے۔' : 'Guest demo login is currently disabled.';
      default:
        return isUr ? 'کارروائی مکمل نہیں ہو سکی۔ دوبارہ کوشش کریں۔' : 'Could not complete request. Please try again.';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (checkResult.status === 'invalid' || checkResult.status === 'idle') {
      setError(errorText('INVALID_EMAIL'));
      return;
    }

    setLoading(true);

    let endpoint = '/api/auth/login';
    let payload: Record<string, string> = {
      email: email.trim().toLowerCase(),
      password,
    };

    if (checkResult.status === 'admin' && checkResult.needsPasswordSetup) {
      endpoint = '/api/auth/admin-setup';
      payload = {
        name: name.trim() || 'Administrator',
        email: email.trim().toLowerCase(),
        password,
      };
    } else if (checkResult.status === 'new') {
      endpoint = '/api/auth/register';
      payload = {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
      };
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { user?: AuthUser; token?: string; error?: string };
      if (!res.ok || !data.user || !data.token) {
        setError(errorText(data.error || 'UNKNOWN'));
        return;
      }
      onRefreshStatus();
      onAuthSuccess(data.user, data.token);
      setPassword('');
      onClose?.();
    } catch {
      setError(errorText('UNKNOWN'));
    } finally {
      setLoading(false);
    }
  };

  const handleDemoGuest = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/demo-guest', { method: 'POST' });
      const data = (await res.json()) as { user?: AuthUser; token?: string; error?: string };
      if (!res.ok || !data.user || !data.token) {
        setError(errorText(data.error || 'UNKNOWN'));
        return;
      }
      onAuthSuccess(data.user, data.token);
      onClose?.();
    } catch {
      setError(errorText('UNKNOWN'));
    } finally {
      setLoading(false);
    }
  };

  const handleSignOutClick = async () => {
    if (authToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // Proceed with local sign-out
      }
    }
    onLogout();
    onClose?.();
  };

  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault();
    if (!authToken || !user) return;
    const trimmed = editName.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      setNameFeedback({
        type: 'err',
        text: isUr
          ? 'نام 2 سے 60 حروف کے درمیان ہونا چاہیے۔'
          : 'Name must be between 2 and 60 characters.',
      });
      return;
    }

    setSavingName(true);
    setNameFeedback(null);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        setNameFeedback({
          type: 'err',
          text: isUr ? 'نام تبدیل نہیں ہو سکا۔ دوبارہ کوشش کریں۔' : 'Could not update name. Please try again.',
        });
        return;
      }
      onUserUpdated?.(data.user);
      setNameFeedback({
        type: 'ok',
        text: isUr ? 'نام کامیابی سے محفوظ ہو گیا۔' : 'Display name updated.',
      });
    } catch {
      setNameFeedback({
        type: 'err',
        text: isUr ? 'نیٹ ورک خرابی۔ دوبارہ کوشش کریں۔' : 'Network error. Please try again.',
      });
    } finally {
      setSavingName(false);
    }
  };

  // Signed-in profile & settings card
  if (user) {
    const roleLabel =
      user.role === 'admin'
        ? isUr ? 'ایڈمن' : 'Admin'
        : user.role === 'guest'
          ? isUr ? 'ڈیمو گیسٹ' : 'Demo Guest'
          : isUr ? 'تصدیق شدہ صارف' : 'Verified User';

    const nameUnchanged = editName.trim() === user.name.trim();

    return (
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#1D4ED8]/10 text-[#1D4ED8] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]">
              {user.role === 'admin' ? <Shield className="h-6 w-6" /> : <BadgeCheck className="h-6 w-6" />}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                {user.name}
              </h2>
              <div className="text-xs text-[#5B6678] dark:text-[#94A3B8] truncate">
                {user.email}
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                <span className="font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">{roleLabel}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {user.transfersCount} {isUr ? 'فائلیں' : 'transfers'}
                </span>
              </div>
            </div>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#5B6678] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Settings section */}
        <div className="border-t border-[#EEF0F4] dark:border-[#1E293B] pt-4 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#5B6678] dark:text-[#94A3B8]">
            <Settings className="h-3.5 w-3.5" />
            <span>{isUr ? 'سیٹنگز' : 'Settings'}</span>
          </div>

          {/* Change Display Name */}
          <form onSubmit={handleSaveName} className="space-y-2">
            <label
              htmlFor="account-display-name"
              className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
            >
              {isUr ? 'صارف کا نام تبدیل کریں' : 'Display name'}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="account-display-name"
                type="text"
                value={editName}
                onChange={(e) => {
                  setEditName(e.target.value);
                  if (nameFeedback) setNameFeedback(null);
                }}
                minLength={2}
                maxLength={60}
                required
                placeholder={isUr ? 'اپنا نام درج کریں' : 'Enter your name'}
                className="min-h-[44px] flex-1 min-w-0 rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F1521] px-3.5 text-sm text-[#0F172A] dark:text-[#F1F5F9] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
              />
              <button
                type="submit"
                disabled={savingName || nameUnchanged}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-45"
              >
                {savingName ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>{isUr ? 'محفوظ' : 'Save'}</span>
              </button>
            </div>
            {nameFeedback && (
              <p
                role="status"
                className={`text-xs font-medium ${
                  nameFeedback.type === 'ok'
                    ? 'text-[#047857] dark:text-[#6EE7B7]'
                    : 'text-[#B91C1C] dark:text-[#FCA5A5]'
                }`}
              >
                {nameFeedback.text}
              </p>
            )}
          </form>

          {/* Language & Theme quick settings */}
          {(onToggleLang || onToggleTheme) && (
            <div className="grid grid-cols-2 gap-2">
              {onToggleLang && (
                <button
                  type="button"
                  onClick={onToggleLang}
                  className="inline-flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#0F1521] px-3.5 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#EEF2F6] dark:hover:bg-[#1E293B] transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <Languages className="h-4 w-4 text-[#5B6678] dark:text-[#94A3B8]" />
                    <span>{isUr ? 'زبان' : 'Language'}</span>
                  </span>
                  <span className="text-[#1D4ED8] dark:text-[#60A5FA]">
                    {isUr ? 'EN' : 'اردو'}
                  </span>
                </button>
              )}

              {onToggleTheme && theme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="inline-flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#0F1521] px-3.5 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#EEF2F6] dark:hover:bg-[#1E293B] transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    {theme === 'dark' ? (
                      <Sun className="h-4 w-4 text-[#F59E0B]" />
                    ) : (
                      <Moon className="h-4 w-4 text-[#5B6678]" />
                    )}
                    <span>{isUr ? 'تھیم' : 'Theme'}</span>
                  </span>
                  <span className="text-[#1D4ED8] dark:text-[#60A5FA]">
                    {theme === 'dark' ? (isUr ? 'روشن' : 'Light') : (isUr ? 'ڈارک' : 'Dark')}
                  </span>
                </button>
              )}
            </div>
          )}

          {/* Default QR Code Style */}
          {qrDesign && onChangeQrDesign && (
            <div>
              <button
                type="button"
                onClick={() => setShowQrSettings((prev) => !prev)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#0F1521] px-3.5 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#EEF2F6] dark:hover:bg-[#1E293B] transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <Palette className="h-4 w-4 text-[#1D4ED8] dark:text-[#60A5FA]" />
                  <span>{isUr ? 'ڈیفالٹ کیو آر ڈیزائن' : 'Default QR design'}</span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-[#5B6678] transition-transform ${
                    showQrSettings ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showQrSettings && (
                <div className="-mt-2">
                  <QrDesignerControls
                    design={qrDesign}
                    onChange={onChangeQrDesign}
                    lang={lang}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2.5 pt-1">
          {onOpenDashboard && (
            <button
              type="button"
              onClick={() => {
                onOpenDashboard();
                onClose?.();
              }}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F1521] px-5 py-2.5 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#EEF2F6] dark:hover:bg-[#1E293B] transition-colors"
            >
              <BarChart3 className="h-4 w-4 text-[#1D4ED8] dark:text-[#60A5FA]" />
              <span>{isUr ? 'اینالیٹکس ڈیش بورڈ کھولیں' : 'Open Transfer Dashboard'}</span>
            </button>
          )}

          {user.role === 'admin' && (
            <button
              type="button"
              onClick={() => {
                onOpenAdmin();
                onClose?.();
              }}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors"
            >
              <Shield className="h-4 w-4" />
              <span>{isUr ? 'ایڈمن پینل کھولیں' : 'Open Admin Console'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSignOutClick}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] px-5 py-2.5 text-sm font-semibold text-[#334155] dark:text-[#CBD5E1] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C] hover:border-[#FCA5A5] dark:hover:bg-[#7F1D1D]/25 dark:hover:text-[#FCA5A5]"
          >
            <LogOut className="h-4 w-4" />
            <span>{isUr ? 'لاگ آؤٹ' : 'Sign out'}</span>
          </button>
        </div>
      </div>
    );
  }

  // Unified email-first Sign In / Register flow
  const showNameField = checkResult.status === 'new';
  const showPasswordField =
    checkResult.status === 'admin' ||
    checkResult.status === 'verified' ||
    checkResult.status === 'new';

  const submitLabel = (() => {
    if (checkResult.status === 'admin') {
      return checkResult.needsPasswordSetup
        ? isUr ? 'پاس ورڈ سیٹ کریں اور ایڈمن کھولیں' : 'Set Password & Open Admin'
        : isUr ? 'بطور ایڈمن لاگ ان کریں' : 'Sign in as Admin';
    }
    if (checkResult.status === 'verified') {
      return isUr ? 'لاگ ان کریں' : 'Sign in';
    }
    if (checkResult.status === 'new') {
      return isUr ? 'رجسٹر کر کے لاگ ان کریں' : 'Register & Sign in';
    }
    return isUr ? 'جاری رکھیں' : 'Continue';
  })();

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
            {isUr ? 'سائن ان کریں' : 'Sign in'}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#5B6678] dark:text-[#94A3B8]">
            {isUr
              ? 'اپنا ای میل لکھیں — ایڈمن، تصدیق شدہ صارف یا نیا اکاؤنٹ خودکار پہچان لیا جائے گا۔'
              : 'Enter your email — we automatically detect Admin, Verified, or New accounts.'}
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#5B6678] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {/* Email Input + Live Classification Indicator */}
        <div>
          <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
            {isUr ? 'ای میل ایڈریس' : 'Email address'}
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              required
              autoFocus
              autoComplete="email"
              placeholder="name@example.com"
              className="min-h-[48px] w-full rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F1521] pl-10 pr-4 text-sm text-[#0F172A] dark:text-[#F1F5F9] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
            />
          </div>

          {/* Live Email Status Row (Zero-pill clean inline feedback) */}
          <div className="mt-2 min-h-[22px] text-xs font-medium flex items-center gap-2">
            {checkResult.status === 'checking' && (
              <span className="inline-flex items-center gap-1.5 text-[#5B6678] dark:text-[#94A3B8]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{isUr ? 'ای میل چیک ہو رہا ہے…' : 'Checking email…'}</span>
              </span>
            )}

            {checkResult.status === 'admin' && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                <Shield className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {isUr
                    ? checkResult.needsPasswordSetup
                      ? 'ایڈمن — پہلی بار پاس ورڈ سیٹ کریں'
                      : 'ایڈمن اکاؤنٹ'
                    : checkResult.needsPasswordSetup
                      ? 'Admin · Create your password to unlock console'
                      : 'Admin'}
                </span>
              </span>
            )}

            {checkResult.status === 'verified' && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#047857] dark:text-[#6EE7B7]">
                <BadgeCheck className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {isUr
                    ? `تصدیق شدہ صارف${checkResult.name ? ` · ${checkResult.name}` : ''}`
                    : `Verified (Registered User)${checkResult.name ? ` · ${checkResult.name}` : ''}`}
                </span>
              </span>
            )}

            {checkResult.status === 'new' && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#B45309] dark:text-[#FCD34D]">
                <UserPlus className="h-3.5 w-3.5 shrink-0" />
                <span>{isUr ? 'نیا ای میل — پہلے رجسٹر کریں' : 'New (Register First)'}</span>
              </span>
            )}
          </div>
        </div>

        {/* Dynamic Name field for New users */}
        <AnimatePresence initial={false}>
          {showNameField && (
            <motion.div
              key="field-name"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
            >
              <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                {isUr ? 'پورا نام' : 'Full name'}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder={isUr ? 'مثال: احمد خان' : 'e.g. Alex Morgan'}
                className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F1521] px-4 text-sm text-[#0F172A] dark:text-[#F1F5F9] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dynamic Password field once email status resolves */}
        <AnimatePresence initial={false}>
          {showPasswordField && (
            <motion.div
              key="field-password"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
            >
              <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                {checkResult.status === 'admin' && checkResult.needsPasswordSetup
                  ? isUr ? 'نیا ایڈمن پاس ورڈ (کم از کم 8 حروف)' : 'Create admin password (min 8 chars)'
                  : checkResult.status === 'new'
                    ? isUr ? 'پاس ورڈ بنائیں (کم از کم 6 حروف)' : 'Create password (min 6 chars)'
                    : isUr ? 'پاس ورڈ' : 'Password'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={checkResult.status === 'admin' && checkResult.needsPasswordSetup ? 8 : 6}
                  autoComplete={checkResult.status === 'new' || checkResult.needsPasswordSetup ? 'new-password' : 'current-password'}
                  placeholder="••••••••"
                  className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F1521] pl-4 pr-11 text-sm text-[#0F172A] dark:text-[#F1F5F9] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 px-4 py-2.5 text-xs sm:text-sm text-[#991B1B] dark:text-[#FCA5A5]"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading || !showPasswordField}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] active:scale-[0.98] disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : checkResult.status === 'admin' ? (
            <Shield className="h-4 w-4" />
          ) : checkResult.status === 'verified' ? (
            <BadgeCheck className="h-4 w-4" />
          ) : (
            <UserPlus className="h-4 w-4" />
          )}
          <span>{submitLabel}</span>
        </button>
      </form>

      {/* Instant non-admin demo guest session */}
      {authStatus?.settings.allowGuestDemo !== false && (
        <div className="mt-5 pt-4 border-t border-[#EEF0F4] dark:border-[#1E293B]">
          <button
            type="button"
            onClick={handleDemoGuest}
            disabled={loading}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F1521] px-4 py-2.5 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] transition-colors hover:bg-[#EEF2F6] dark:hover:bg-[#1E293B] disabled:opacity-60"
          >
            <UserCheck className="h-4 w-4" />
            <span>{isUr ? 'ڈیمو گیسٹ کے طور پر جاری رکھیں' : 'Continue as Demo Guest'}</span>
          </button>
        </div>
      )}
    </div>
  );
}

interface AuthViewProps extends Omit<AuthFormProps, 'onClose'> {}

export function AuthView(props: AuthViewProps) {
  return (
    <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-6 sm:p-8">
      <AuthModalContent {...props} />
    </div>
  );
}

interface AuthPopupModalProps extends AuthFormProps {
  open: boolean;
  onClose: () => void;
}

export function AuthPopupModal({ open, onClose, ...rest }: AuthPopupModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="auth-popup-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[95] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
        >
          <motion.div
            key="auth-popup-dialog"
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-6 shadow-2xl"
          >
            <AuthModalContent {...rest} onClose={onClose} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
