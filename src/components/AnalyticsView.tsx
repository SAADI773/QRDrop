import { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Ban,
  BarChart3,
  Check,
  Download,
  Globe2,
  Loader2,
  LogIn,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { formatBytes, formatClockTime, formatCodeDisplay, formatRelativeTime } from '../lib/format.ts';
import type {
  AnalyticsEventType,
  AuthUser,
  DashboardAnalyticsResponse,
  Language,
} from '../types.ts';

interface Props {
  lang: Language;
  authUser: AuthUser | null;
  authToken: string | null;
  onOpenAuth: () => void;
}

// Simplified equirectangular continent silhouettes (viewBox 0 0 360 180)
// x = lon + 180, y = 90 - lat
const WORLD_LAND_PATHS = [
  // North America
  'M32,28 L55,22 L88,24 L112,34 L120,48 L104,56 L96,66 L82,78 L72,82 L64,74 L52,62 L40,52 L34,42 Z',
  // Greenland
  'M128,14 L152,12 L158,24 L142,32 L130,26 Z',
  // South America
  'M98,92 L114,94 L126,108 L122,126 L112,146 L104,158 L98,148 L96,126 L90,108 Z',
  // Europe
  'M168,26 L192,22 L212,28 L216,42 L198,46 L184,48 L170,44 Z',
  // Africa
  'M168,54 L196,52 L218,62 L226,80 L216,108 L204,128 L192,126 L182,104 L172,86 L162,72 Z',
  // Asia
  'M214,22 L262,18 L302,26 L318,40 L306,58 L286,70 L272,84 L256,80 L244,72 L226,64 L214,48 Z',
  // India / Arabia highlight landmass
  'M224,62 L242,60 L254,76 L246,88 L234,76 Z',
  // Southeast Asia / Japan
  'M314,44 L322,42 L324,52 L316,54 Z',
  'M278,86 L296,88 L302,94 L282,94 Z',
  // Australia
  'M288,112 L318,110 L328,124 L318,138 L296,136 L284,126 Z',
];

function projectLonLat(lon: number, lat: number): { x: number; y: number } {
  const x = Math.max(4, Math.min(356, lon + 180));
  const y = Math.max(4, Math.min(176, 90 - lat));
  return { x, y };
}

export function AnalyticsView({ lang, authUser, authToken, onOpenAuth }: Props) {
  const isUr = lang === 'ur';
  const [data, setData] = useState<DashboardAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmRevokeAll, setConfirmRevokeAll] = useState(false);
  const [revokingAll, setRevokingAll] = useState(false);
  const [revokingCode, setRevokingCode] = useState<string | null>(null);
  const [savingArchive, setSavingArchive] = useState(false);
  const [eventFilter, setEventFilter] = useState<'all' | AnalyticsEventType>('all');
  const [transferFilter, setTransferFilter] = useState<'active' | 'archived' | 'all'>('all');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2800);
  };

  const loadAnalytics = useCallback(
    async (silent = false) => {
      if (!authToken) return;
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/dashboard/analytics', {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) {
          setError(isUr ? 'ڈیش بورڈ ڈیٹا لوڈ نہیں ہو سکا۔' : 'Could not load dashboard analytics.');
          return;
        }
        const json = (await res.json()) as DashboardAnalyticsResponse;
        setData(json);
      } catch {
        setError(isUr ? 'نیٹ ورک خرابی۔' : 'Network error loading analytics.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authToken, isUr],
  );

  useEffect(() => {
    if (authToken) {
      loadAnalytics(false);
    } else {
      setData(null);
    }
  }, [authToken, loadAnalytics]);

  const handleRevokeAll = async () => {
    if (!authToken || revokingAll) return;
    setRevokingAll(true);
    try {
      const res = await fetch('/api/dashboard/revoke-all', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const json = (await res.json()) as { revokedCount: number };
        setConfirmRevokeAll(false);
        showToast(
          isUr
            ? `${json.revokedCount} فعال لنکس منسوخ کر دیے گئے`
            : `Revoked ${json.revokedCount} active link(s)`,
        );
        await loadAnalytics(true);
      }
    } finally {
      setRevokingAll(false);
    }
  };

  const handleRevokeOne = async (code: string) => {
    if (!authToken || revokingCode) return;
    setRevokingCode(code);
    try {
      const res = await fetch(`/api/dashboard/transfers/${encodeURIComponent(code)}/revoke`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        showToast(isUr ? `لنک ${code} منسوخ ہو گیا` : `Revoked ${code}`);
        await loadAnalytics(true);
      }
    } finally {
      setRevokingCode(null);
    }
  };

  const handleArchiveDaysChange = async (days: number) => {
    if (!authToken || savingArchive) return;
    setSavingArchive(true);
    try {
      const res = await fetch('/api/dashboard/settings', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ archiveAfterDays: days }),
      });
      if (res.ok) {
        showToast(
          isUr
            ? `خودکار آرکائیو ${days} دن پر سیٹ ہو گیا`
            : `Auto-archive set to ${days} day(s)`,
        );
        await loadAnalytics(true);
      }
    } finally {
      setSavingArchive(false);
    }
  };

  const handleExportCsv = async () => {
    if (!authToken) return;
    try {
      const res = await fetch('/api/dashboard/export-csv', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return;
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `qrdrop-audit-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast(isUr ? 'CSV ایکسپورٹ ہو گئی' : 'Audit CSV downloaded');
    } catch {
      // Ignore export error
    }
  };

  if (!authUser || !authToken) {
    return (
      <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1D4ED8]/10 text-[#1D4ED8] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]">
          <BarChart3 className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-[#0F172A] dark:text-[#F1F5F9]">
          {isUr ? 'سینڈر اینالیٹکس ڈیش بورڈ' : 'Sender Analytics Dashboard'}
        </h2>
        <p className="mt-1.5 mx-auto max-w-sm text-xs leading-relaxed text-[#5B6678] dark:text-[#94A3B8]">
          {isUr
            ? 'اپنے لنکس کے سکین، ڈاؤنلوڈ، وقت کے مطابق ہیٹ میپ، شہروں کی تفصیل اور فوری منسوخی دیکھنے کے لیے سائن ان کریں۔'
            : 'Sign in to inspect scans, unique devices, open-time heatmap, city breakdown, CSV audit export, and one-tap link revocation.'}
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF]"
        >
          <LogIn className="h-4 w-4" />
          <span>{isUr ? 'سائن ان کریں' : 'Sign in'}</span>
        </button>
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="flex min-h-[300px] items-center justify-center rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F]">
        <Loader2 className="h-7 w-7 animate-spin text-[#1D4ED8]" />
      </div>
    );
  }

  const heatmap = data?.heatmap ?? new Array<number>(24).fill(0);
  const maxHour = Math.max(1, ...heatmap);
  const citiesWithCoords = (data?.cities ?? []).filter(
    (c) => typeof c.lat === 'number' && typeof c.lon === 'number',
  );
  const maxCityCount = Math.max(1, ...(data?.cities ?? []).map((c) => c.count));

  const filteredEvents = (data?.events ?? []).filter(
    (ev) => eventFilter === 'all' || ev.eventType === eventFilter,
  );
  const filteredTransfers = (data?.transfers ?? []).filter((tr) => {
    if (transferFilter === 'archived') return tr.archived;
    if (transferFilter === 'active') {
      return !tr.archived && !tr.revokedAt && tr.status !== 'expired' && tr.status !== 'deleted' && Date.now() < tr.expiresAt;
    }
    return true;
  });

  const heatColor = (count: number) => {
    if (count === 0) return 'bg-[#F1F5F9] dark:bg-[#1E293B]';
    const ratio = count / maxHour;
    if (ratio >= 0.75) return 'bg-[#1D4ED8] text-white';
    if (ratio >= 0.5) return 'bg-[#3B82F6] text-white';
    if (ratio >= 0.25) return 'bg-[#93C5FD] dark:bg-[#1E40AF] text-[#0F172A] dark:text-white';
    return 'bg-[#DBEAFE] dark:bg-[#1E3A8A]/60 text-[#1E3A8A] dark:text-[#BFDBFE]';
  };

  return (
    <div className="space-y-5">
      {/* Header + One-Tap Revoke + Refresh */}
      <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
              <BarChart3 className="h-3.5 w-3.5" />
              <span>
                {authUser.role === 'admin'
                  ? isUr ? 'تمام ٹرانسفرز (ایڈمن)' : 'All transfers (Admin)'
                  : isUr ? 'میرے ٹرانسفرز' : 'My transfers'}
              </span>
            </div>
            <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
              {isUr ? 'اینالیٹکس اور کنٹرول ڈیش بورڈ' : 'Transfer Dashboard'}
            </h1>
            <p className="mt-0.5 text-xs text-[#5B6678] dark:text-[#94A3B8]">
              {authUser.email}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {toast && (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#D1FAE5] dark:bg-[#064E3B]/40 px-3 py-1.5 text-xs font-semibold text-[#065F46] dark:text-[#6EE7B7]">
                <Check className="h-3.5 w-3.5" />
                {toast}
              </span>
            )}
            <button
              type="button"
              onClick={() => loadAnalytics(true)}
              disabled={refreshing}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#0F1521] px-3.5 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#EEF2F6]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{isUr ? 'ریفریش' : 'Refresh'}</span>
            </button>

            {confirmRevokeAll ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleRevokeAll}
                  disabled={revokingAll}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#B91C1C] px-3.5 text-xs font-semibold text-white hover:bg-[#991B1B]"
                >
                  {revokingAll ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ban className="h-3.5 w-3.5" />}
                  <span>{isUr ? 'پکی منسوخی' : 'Confirm Revoke All'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRevokeAll(false)}
                  className="min-h-[40px] rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] px-3 text-xs font-semibold"
                >
                  {isUr ? 'منسوخ' : 'Cancel'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={(data?.kpis.activeLinks ?? 0) === 0}
                onClick={() => setConfirmRevokeAll(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#FCA5A5]/80 dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#7F1D1D]/20 px-3.5 text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEE2E2] disabled:opacity-45"
              >
                <Ban className="h-3.5 w-3.5" />
                <span>{isUr ? 'تمام لنکس فوری بند کریں' : 'Revoke All Active'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 px-4 py-3 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* KPI Strip */}
      {data && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {[
              { label: isUr ? 'کل سکین' : 'Scans', value: data.kpis.totalScans },
              { label: isUr ? 'منفرد ڈیوائسز' : 'Unique devices', value: data.kpis.uniqueDevices },
              { label: isUr ? 'ڈاؤنلوڈز' : 'Downloads', value: data.kpis.totalDownloads },
              { label: isUr ? 'فعال لنکس' : 'Active links', value: data.kpis.activeLinks },
              { label: isUr ? 'غلط پن کوششیں' : 'PIN fails', value: data.kpis.pinFails },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-4"
              >
                <div className="text-[11px] font-medium text-[#5B6678] dark:text-[#94A3B8]">
                  {kpi.label}
                </div>
                <div dir="ltr" className="mt-1.5 font-mono text-2xl font-bold text-[#0F172A] dark:text-[#F1F5F9] tabular-nums">
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          {/* Time-of-day Heatmap */}
          <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {isUr ? 'اوپن اور سکین ہیٹ میپ (24 گھنٹے)' : 'Time-of-day heatmap (opens & scans)'}
              </h2>
              <span className="text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                {isUr ? 'زیادہ سے زیادہ' : 'Peak'}: {Math.max(0, ...heatmap)} / hr
              </span>
            </div>

            <div className="grid grid-cols-6 sm:grid-cols-12 lg:grid-cols-24 gap-1.5">
              {heatmap.map((count, hour) => (
                <div key={hour} className="flex flex-col items-center gap-1">
                  <div
                    title={`${String(hour).padStart(2, '0')}:00 — ${count} open(s)`}
                    className={`flex h-9 w-full items-center justify-center rounded-lg text-[10px] font-mono font-semibold tabular-nums transition-colors ${heatColor(count)}`}
                  >
                    {count > 0 ? count : ''}
                  </div>
                  <span dir="ltr" className="text-[9px] font-mono text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                    {String(hour).padStart(2, '0')}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Geographic Scan Map (City-Level) + Auto-Archive */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-5">
            <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-6">
              <div className="flex items-center gap-2 mb-3">
                <Globe2 className="h-4 w-4 text-[#1D4ED8] dark:text-[#60A5FA]" />
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {isUr ? 'سکینز کا جغرافیائی نقشہ (شہر کی سطح)' : 'Geographic scan map (city-level)'}
                </h2>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#EEF0F4] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0B0F17] p-2">
                <svg
                  viewBox="0 0 360 180"
                  className="w-full h-auto block"
                  role="img"
                  aria-label="City scan map"
                >
                  <line x1="0" y1="90" x2="360" y2="90" stroke="currentColor" strokeOpacity="0.08" strokeDasharray="3 3" />
                  <line x1="180" y1="0" x2="180" y2="180" stroke="currentColor" strokeOpacity="0.08" strokeDasharray="3 3" />
                  {WORLD_LAND_PATHS.map((d, idx) => (
                    <path
                      key={idx}
                      d={d}
                      className="fill-[#E2E8F0] dark:fill-[#1E293B] stroke-[#CBD5E1] dark:stroke-[#334155]"
                      strokeWidth="0.6"
                    />
                  ))}
                  {citiesWithCoords.map((city) => {
                    const { x, y } = projectLonLat(city.lon!, city.lat!);
                    const radius = 2.8 + (city.count / maxCityCount) * 4.5;
                    return (
                      <g key={`${city.city}-${city.country}`}>
                        <circle
                          cx={x}
                          cy={y}
                          r={radius + 2.5}
                          className="fill-[#1D4ED8]/20 dark:fill-[#60A5FA]/25"
                        />
                        <circle
                          cx={x}
                          cy={y}
                          r={radius}
                          className="fill-[#1D4ED8] dark:fill-[#60A5FA]"
                        >
                          <title>
                            {city.city}{city.country ? `, ${city.country}` : ''} — {city.count}
                          </title>
                        </circle>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {data.cities.length === 0 ? (
                <p className="mt-3 text-xs text-[#5B6678] dark:text-[#94A3B8]">
                  {isUr ? 'ابھی تک کوئی سکین ریکارڈ نہیں ہوا۔' : 'No scan locations logged yet.'}
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[#EEF0F4] dark:divide-[#1E293B]">
                  {data.cities.slice(0, 6).map((c) => (
                    <li key={`${c.city}-${c.country}`} className="flex items-center justify-between py-2 text-xs">
                      <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                        {c.city}
                        {c.country ? ` · ${c.country}` : ''}
                      </span>
                      <span className="font-mono font-semibold text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                        {c.count}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {citiesWithCoords.length === 0 && data.cities.length > 0 && (
                <p className="mt-2 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                  {isUr
                    ? 'مقامی نیٹ ورک پر شہر کے نقاط دستیاب نہیں ہوتے — پبلک ہوسٹنگ پر خودکار نظر آئیں گے۔'
                    : 'City coordinates populate automatically from proxy geo headers when accessed over public hosting.'}
                </p>
              )}
            </div>

            {/* Auto-Archive & Controls */}
            <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <Archive className="h-4 w-4 text-[#1D4ED8] dark:text-[#60A5FA]" />
                  <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {isUr ? 'خودکار آرکائیو' : 'Auto-archive old transfers'}
                  </h2>
                </div>
                <p className="text-xs leading-relaxed text-[#5B6678] dark:text-[#94A3B8]">
                  {isUr
                    ? 'ختم شدہ یا مکمل ٹرانسفرز مقررہ دنوں کے بعد خودکار آرکائیو ہو جاتے ہیں۔'
                    : 'Completed, expired, or revoked transfers automatically move to the archive after your selected window.'}
                </p>
                <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0F1521] p-1">
                  {([1, 7, 30, 90] as const).map((days) => (
                    <button
                      key={days}
                      type="button"
                      disabled={savingArchive}
                      onClick={() => handleArchiveDaysChange(days)}
                      className={`min-h-[38px] rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                        data.archiveAfterDays === days
                          ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                          : 'text-[#5B6678] dark:text-[#94A3B8]'
                      }`}
                    >
                      {days}d
                    </button>
                  ))}
                </div>

                <div className="pt-2 space-y-2 text-xs text-[#334155] dark:text-[#CBD5E1]">
                  <div className="flex items-center justify-between py-1.5 border-b border-[#EEF0F4] dark:border-[#1E293B]">
                    <span>{isUr ? 'منسوخ شدہ لنکس' : 'Revoked links'}</span>
                    <span className="font-mono font-semibold tabular-nums">{data.kpis.revokedLinks}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <span>{isUr ? 'آرکائیو شدہ' : 'Archived transfers'}</span>
                    <span className="font-mono font-semibold tabular-nums">{data.kpis.archivedCount}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#0F172A] dark:bg-[#F1F5F9] px-4 py-2.5 text-xs font-semibold text-white dark:text-[#0F172A] hover:bg-[#1E293B]"
              >
                <Download className="h-4 w-4" />
                <span>{isUr ? 'آڈٹ لاگ CSV ڈاؤنلوڈ کریں' : 'Export Audit Log (CSV)'}</span>
              </button>
            </div>
          </div>

          {/* Sender Transfers Table */}
          <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EEF0F4] dark:border-[#1E293B]">
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {isUr ? 'لنکس کا انتظام' : 'Transfers'}
              </h2>
              <div className="flex items-center gap-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0F1521] p-1">
                {(['all', 'active', 'archived'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTransferFilter(f)}
                    className={`min-h-[32px] rounded-lg px-3 text-xs font-semibold capitalize ${
                      transferFilter === f
                        ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                        : 'text-[#5B6678] dark:text-[#94A3B8]'
                    }`}
                  >
                    {f === 'all' ? (isUr ? 'تمام' : 'All') : f === 'active' ? (isUr ? 'فعال' : 'Active') : isUr ? 'آرکائیو' : 'Archived'}
                  </button>
                ))}
              </div>
            </div>

            {filteredTransfers.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#5B6678] dark:text-[#94A3B8]">
                {isUr ? 'کوئی ریکارڈ نہیں ملا۔' : 'No transfers match this filter.'}
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-[#EEF0F4] dark:divide-[#1E293B]">
                {filteredTransfers.map((tr) => {
                  const isActive =
                    !tr.revokedAt &&
                    tr.status !== 'expired' &&
                    tr.status !== 'deleted' &&
                    Date.now() < tr.expiresAt;
                  return (
                    <li key={tr.code} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                          <span className="truncate max-w-[260px]">{tr.fileName}</span>
                          {tr.revokedAt && (
                            <span className="text-[11px] font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
                              {isUr ? 'منسوخ' : 'Revoked'}
                            </span>
                          )}
                          {tr.archived && (
                            <span className="text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
                              {isUr ? 'آرکائیو شدہ' : 'Archived'}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                          <span dir="ltr" className="font-mono font-semibold text-[#334155] dark:text-[#CBD5E1]">
                            {formatCodeDisplay(tr.code)}
                          </span>
                          <span>·</span>
                          <span>{formatBytes(tr.size)}</span>
                          <span>·</span>
                          <span>{tr.scanCount} scans</span>
                          <span>·</span>
                          <span>{tr.downloadCount} dl</span>
                          <span>·</span>
                          <span>{tr.uniqueDevices} dev</span>
                          <span>·</span>
                          <span>{formatRelativeTime(tr.createdAt, lang)}</span>
                        </div>
                      </div>

                      {isActive && (
                        <button
                          type="button"
                          disabled={revokingCode === tr.code}
                          onClick={() => handleRevokeOne(tr.code)}
                          className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#FCA5A5]/70 dark:border-[#7F1D1D] px-3 text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2]"
                        >
                          {revokingCode === tr.code ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Ban className="h-3.5 w-3.5" />
                          )}
                          <span>{isUr ? 'منسوخ' : 'Revoke'}</span>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Compliance Event Log */}
          <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EEF0F4] dark:border-[#1E293B]">
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {isUr ? 'ایونٹ آڈٹ لاگ' : 'Event log'}
              </h2>
              <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0F1521] p-1">
                {(['all', 'scan', 'open', 'download', 'pin_fail'] as const).map((evType) => (
                  <button
                    key={evType}
                    type="button"
                    onClick={() => setEventFilter(evType)}
                    className={`min-h-[30px] rounded-lg px-2.5 text-[11px] font-semibold ${
                      eventFilter === evType
                        ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                        : 'text-[#5B6678] dark:text-[#94A3B8]'
                    }`}
                  >
                    {evType}
                  </button>
                ))}
              </div>
            </div>

            {filteredEvents.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#5B6678] dark:text-[#94A3B8]">
                {isUr ? 'کوئی ایونٹ موجود نہیں۔' : 'No matching events logged yet.'}
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-[#EEF0F4] dark:divide-[#1E293B] max-h-80 overflow-y-auto">
                {filteredEvents.map((ev) => (
                  <li key={ev.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        {ev.eventType === 'pin_fail' && (
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#B91C1C]" />
                        )}
                        <span className="font-mono uppercase text-[10px] tracking-wide">{ev.eventType}</span>
                        <span className="text-[#64748B] dark:text-[#94A3B8] font-mono">
                          {formatCodeDisplay(ev.transferCode)}
                        </span>
                        <span className="truncate font-normal text-[#5B6678] dark:text-[#94A3B8]">
                          {ev.device}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                        {ev.city}{ev.country ? `, ${ev.country}` : ''} · {ev.fileName}
                      </div>
                    </div>
                    <span dir="ltr" className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8] shrink-0 tabular-nums">
                      {formatClockTime(ev.timestamp)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
