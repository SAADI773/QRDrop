import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Shield,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { AuthPublicStatus, AuthUser, Language } from '../types.ts';

interface Props {
  lang: Language;
  user: AuthUser | null;
  authStatus: AuthPublicStatus | null;
  authToken: string | null;
  onAuthSuccess: (user: AuthUser, token: string) => void;
  onLogout: () => void;
  onOpenAdmin: () => void;
  onRefreshStatus: () => void;
}

type AuthMode = 'login' | 'register' | 'admin-setup';

export function AuthView({
  lang,
  user,
  authStatus,
  authToken,
  onAuthSuccess,
  onLogout,
  onOpenAdmin,
  onRefreshStatus,
}: Props) {
  const isUr = lang === 'ur';
  const adminNeedsSetup = authStatus ? !authStatus.adminConfigured : false;

  const [mode, setMode] = useState<AuthMode>(() => (adminNeedsSetup ? 'admin-setup' : 'login'));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errorText = (code: string): string => {
    switch (code) {
      case 'INVALID_EMAIL':
        return isUr ? 'براہ کرم درست ای میل درج کریں۔' : 'Please enter a valid email address.';
      case 'INVALID_NAME':
        return isUr ? 'براہ کرم کم از کم 2 حروف کا نام درج کریں۔' : 'Name must be at least 2 characters.';
      case 'WEAK_PASSWORD':
        return isUr
          ? mode === 'admin-setup'
            ? 'ایڈمن پاس ورڈ کم از کم 8 حروف کا ہونا چاہیے۔'
            : 'پاس ورڈ کم از کم 6 حروف کا ہونا چاہیے۔'
          : mode === 'admin-setup'
            ? 'Admin password must be at least 8 characters.'
            : 'Password must be at least 6 characters.';
      case 'EMAIL_EXISTS':
        return isUr ? 'یہ ای میل پہلے سے رجسٹرڈ ہے۔' : 'An account with this email already exists.';
      case 'INVALID_CREDENTIALS':
        return isUr ? 'ای میل یا پاس ورڈ غلط ہے۔' : 'Incorrect email or password.';
      case 'ACCOUNT_SUSPENDED':
        return isUr ? 'آپ کا اکاؤنٹ معطل کر دیا گیا ہے۔' : 'This account has been suspended by an administrator.';
      case 'ADMIN_ALREADY_CONFIGURED':
        return isUr ? 'ایڈمن اکاؤنٹ پہلے ہی سیٹ اپ ہو چکا ہے۔' : 'An admin account has already been configured. Please sign in.';
      case 'GUEST_DISABLED':
        return isUr ? 'ڈیمو گیسٹ لاگ ان ایڈمن کی جانب سے بند ہے۔' : 'Guest demo login is currently disabled by the administrator.';
      default:
        return isUr ? 'کارروائی مکمل نہیں ہو سکی۔ دوبارہ کوشش کریں۔' : 'Could not complete request. Please try again.';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const endpoint =
      mode === 'admin-setup'
        ? '/api/auth/admin-setup'
        : mode === 'register'
          ? '/api/auth/register'
          : '/api/auth/login';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'login'
            ? { email: email.trim(), password }
            : { name: name.trim(), email: email.trim(), password },
        ),
      });
      const data = (await res.json()) as { user?: AuthUser; token?: string; error?: string };
      if (!res.ok || !data.user || !data.token) {
        setError(errorText(data.error || 'UNKNOWN'));
        return;
      }
      onRefreshStatus();
      onAuthSuccess(data.user, data.token);
      setPassword('');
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
        // Proceed with local sign-out regardless
      }
    }
    onLogout();
  };

  // Signed-in profile card
  if (user) {
    const roleLabel =
      user.role === 'admin'
        ? isUr ? 'ایڈمنسٹریٹر' : 'Administrator'
        : user.role === 'guest'
          ? isUr ? 'ڈیمو گیسٹ' : 'Demo Guest'
          : isUr ? 'ڈیمو یوزر' : 'Demo Member';

    return (
      <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-6 border-b border-[#EEF0F4] dark:border-[#1E293B]">
          <div className="flex items-center gap-4 min-w-0">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#1D4ED8]/10 text-[#1D4ED8] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]">
              {user.role === 'admin' ? <Shield className="h-7 w-7" /> : <UserCheck className="h-7 w-7" />}
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                {user.name}
              </h1>
              <div className="mt-0.5 text-sm text-[#5B6678] dark:text-[#94A3B8] truncate">
                {user.email}
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                <span className="font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">{roleLabel}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {user.transfersCount} {isUr ? 'فائلیں بھیجی گئیں' : 'transfers sent'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSignOutClick}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] px-4 py-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C] hover:border-[#FCA5A5] dark:hover:bg-[#7F1D1D]/25 dark:hover:text-[#FCA5A5]"
          >
            <LogOut className="h-4 w-4" />
            <span>{isUr ? 'لاگ آؤٹ' : 'Sign out'}</span>
          </button>
        </div>

        <div className="mt-6 space-y-4">
          <p className="text-sm leading-relaxed text-[#5B6678] dark:text-[#94A3B8]">
            {isUr
              ? 'آپ کا سیشن محفوظ طور پر فعال ہے۔ یہ سیشن براؤزر میموری میں رہتا ہے اور سائن آؤٹ یا ٹیب بند کرنے پر خودکار ختم ہو جاتا ہے۔'
              : 'Your demo session is active and verified with a server-issued Bearer token held only in memory.'}
          </p>

          {user.role === 'admin' && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] active:scale-[0.98]"
            >
              <Shield className="h-4 w-4" />
              <span>{isUr ? 'ایڈمن پینل کھولیں' : 'Open Admin Console'}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-6 sm:p-8">
      <div className="max-w-md mx-auto">
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
            {mode === 'admin-setup'
              ? isUr ? 'پہلا ایڈمن اکاؤنٹ سیٹ اپ کریں' : 'Claim First-Run Admin'
              : mode === 'register'
                ? isUr ? 'ڈیمو اکاؤنٹ بنائیں' : 'Create demo account'
                : isUr ? 'اکاؤنٹ میں لاگ ان کریں' : 'Sign in to QR Drop'}
          </h1>
          <p className="mt-1.5 text-sm text-[#5B6678] dark:text-[#94A3B8]">
            {mode === 'admin-setup'
              ? isUr
                ? 'پہلی بار ایڈمن پینل استعمال کرنے کے لیے اپنا ای میل اور کم از کم 8 حروف کا پاس ورڈ منتخب کریں۔'
                : 'No admin passcode is configured yet. Create the administrator login once to lock and unlock the console.'
              : isUr
                ? 'ڈیمو آتھنٹیکیشن سسٹم — پاس ورڈ سرور پر محفوظ ہیش (scrypt) کے ساتھ تصدیق ہوتا ہے۔'
                : 'Demo authentication with server-side salted scrypt password verification.'}
          </p>
        </div>

        {/* Mode selector tabs */}
        <div className="mt-6 grid gap-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0F1521] p-1"
          style={{ gridTemplateColumns: adminNeedsSetup ? 'repeat(3, 1fr)' : 'repeat(2, 1fr)' }}
        >
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                : 'text-[#5B6678] dark:text-[#94A3B8]'
            }`}
          >
            {isUr ? 'لاگ ان' : 'Sign in'}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'register'
                ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                : 'text-[#5B6678] dark:text-[#94A3B8]'
            }`}
          >
            {isUr ? 'رجسٹر' : 'Register'}
          </button>
          {adminNeedsSetup && (
            <button
              type="button"
              onClick={() => {
                setMode('admin-setup');
                setError(null);
              }}
              className={`min-h-[40px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'admin-setup'
                  ? 'bg-white dark:bg-[#1E293B] text-[#1D4ED8] dark:text-[#60A5FA] shadow-sm'
                  : 'text-[#5B6678] dark:text-[#94A3B8]'
              }`}
            >
              {isUr ? 'ایڈمن سیٹ اپ' : 'Admin setup'}
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode !== 'login' && (
            <div>
              <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
                {isUr ? 'نام' : 'Full name'}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder={isUr ? 'مثال: احمد خان' : 'e.g. Alex Morgan'}
                className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F1521] px-4 text-sm text-[#0F172A] dark:text-[#F1F5F9] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              {isUr ? 'ای میل ایڈریس' : 'Email address'}
            </label>
            <input
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              placeholder={mode === 'admin-setup' ? 'admin@example.com' : 'user@example.com'}
              className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F1521] px-4 text-sm text-[#0F172A] dark:text-[#F1F5F9] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              {isUr ? 'پاس ورڈ' : 'Password'}
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === 'admin-setup' ? 8 : 6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder={mode === 'admin-setup' ? 'Min 8 characters' : '••••••••'}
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
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 px-4 py-2.5 text-sm text-[#991B1B] dark:text-[#FCA5A5]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] active:scale-[0.98] disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : mode === 'admin-setup' ? (
              <Shield className="h-4 w-4" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            <span>
              {mode === 'admin-setup'
                ? isUr ? 'ایڈمن اکاؤنٹ محفوظ کریں' : 'Create Admin Account'
                : mode === 'register'
                  ? isUr ? 'اکاؤنٹ بنائیں' : 'Create account'
                  : isUr ? 'لاگ ان کریں' : 'Sign in'}
            </span>
          </button>
        </form>

        {/* Instant non-admin demo guest session */}
        {authStatus?.settings.allowGuestDemo !== false && mode === 'login' && (
          <div className="mt-6 pt-5 border-t border-[#EEF0F4] dark:border-[#1E293B] text-center">
            <button
              type="button"
              onClick={handleDemoGuest}
              disabled={loading}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F1521] px-4 py-2.5 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] transition-colors hover:bg-[#EEF2F6] dark:hover:bg-[#1E293B] disabled:opacity-60"
            >
              <UserCheck className="h-4 w-4" />
              <span>{isUr ? 'ڈیمو گیسٹ کے طور پر جاری رکھیں' : 'Continue as Demo Guest'}</span>
            </button>
            <p className="mt-2.5 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              {isUr
                ? 'گیسٹ سیشن صرف عام صارف کی رسائی دیتا ہے۔ ایڈمن پینل کے لیے ایڈمن اکاؤنٹ درکار ہے۔'
                : 'Guest access signs in as a standard member (non-admin) for testing.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
