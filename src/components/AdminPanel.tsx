import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Ban,
  Check,
  Clock,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  ScrollText,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { formatBytes, formatClockTime, formatCodeDisplay, formatCountdown, formatRelativeTime, formatTtlLabel } from '../lib/format.ts';
import { FileTypeIcon } from './FileTypeIcon.tsx';
import type {
  AdminOverview,
  AuditLogEntry,
  AuthUser,
  Language,
  SystemSettings,
  TransferInfo,
} from '../types.ts';

type AdminSection = 'overview' | 'transfers' | 'users' | 'settings' | 'audit';

interface Props {
  lang: Language;
  currentUser: AuthUser;
  authToken: string;
  onSettingsChanged: () => void;
}

export function AdminPanel({ lang, currentUser, authToken, onSettingsChanged }: Props) {
  const isUr = lang === 'ur';
  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [transfers, setTransfers] = useState<TransferInfo[]>([]);
  const [usersList, setUsersList] = useState<AuthUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [settingsForm, setSettingsForm] = useState<SystemSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const [transferSearch, setTransferSearch] = useState('');
  const [transferFilter, setTransferFilter] = useState<'all' | 'active' | 'completed' | 'ended'>('all');
  const [userSearch, setUserSearch] = useState('');
  const [auditCategory, setAuditCategory] = useState<'all' | AuditLogEntry['category']>('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [confirmDeleteTransfer, setConfirmDeleteTransfer] = useState<string | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2500);
  };

  const authHeaders = useCallback(
    () => ({
      Authorization: `Bearer ${authToken}`,
      'Content-Type': 'application/json',
    }),
    [authToken],
  );

  const loadAll = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const headers = { Authorization: `Bearer ${authToken}` };
        const [ovRes, trRes, usRes, auRes] = await Promise.all([
          fetch('/api/admin/overview', { headers }),
          fetch('/api/admin/transfers', { headers }),
          fetch('/api/admin/users', { headers }),
          fetch('/api/admin/audit', { headers }),
        ]);

        if (!ovRes.ok || !trRes.ok || !usRes.ok || !auRes.ok) {
          setError(isUr ? 'ایڈمن ڈیٹا لوڈ کرنے میں مسئلہ آیا۔' : 'Could not load admin data. Check your permissions.');
          return;
        }

        const ovData = (await ovRes.json()) as { overview: AdminOverview };
        const trData = (await trRes.json()) as { transfers: TransferInfo[] };
        const usData = (await usRes.json()) as { users: AuthUser[] };
        const auData = (await auRes.json()) as { logs: AuditLogEntry[] };

        setOverview(ovData.overview);
        setSettingsForm(ovData.overview.settings);
        setTransfers(trData.transfers);
        setUsersList(usData.users);
        setAuditLogs(auData.logs);
      } catch {
        setError(isUr ? 'نیٹ ورک کنکشن چیک کریں۔' : 'Network error loading administration data.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authToken, isUr],
  );

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const handleForceDeleteTransfer = async (code: string) => {
    try {
      const res = await fetch(`/api/admin/transfers/${encodeURIComponent(code)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (res.ok) {
        setConfirmDeleteTransfer(null);
        showToast(isUr ? 'فائل حذف کر دی گئی' : `Deleted ${code}`);
        await loadAll(true);
      }
    } catch {
      // Ignore error
    }
  };

  const handleExtendTransfer = async (code: string) => {
    try {
      const res = await fetch(`/api/admin/transfers/${encodeURIComponent(code)}/extend`, {
        method: 'POST',
        headers: authHeaders(),
      });
      if (res.ok) {
        showToast(isUr ? 'معیاد میں 30 منٹ کا اضافہ ہو گیا' : `Extended ${code} by 30m`);
        await loadAll(true);
      }
    } catch {
      // Ignore error
    }
  };

  const handlePurgeExpired = async () => {
    try {
      const res = await fetch('/api/admin/transfers/purge-expired', {
        method: 'POST',
        headers: authHeaders(),
      });
      if (res.ok) {
        const data = (await res.json()) as { removed: number };
        showToast(
          isUr
            ? `${data.removed} پرانی فائلیں صاف کر دی گئیں`
            : `Purged ${data.removed} expired record(s)`,
        );
        await loadAll(true);
      }
    } catch {
      // Ignore error
    }
  };

  const handleUpdateUser = async (
    id: string,
    patch: { role?: 'admin' | 'user'; status?: 'active' | 'suspended' },
  ) => {
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        showToast(isUr ? 'صارف اپڈیٹ ہو گیا' : 'User updated');
        await loadAll(true);
      }
    } catch {
      // Ignore error
    }
  };

  const handleDeleteUser = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (res.ok) {
        setConfirmDeleteUser(null);
        showToast(isUr ? 'صارف حذف کر دیا گیا' : 'User removed');
        await loadAll(true);
      }
    } catch {
      // Ignore error
    }
  };

  const handleSaveSettings = async () => {
    if (!settingsForm) return;
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: authHeaders(),
        body: JSON.stringify(settingsForm),
      });
      if (res.ok) {
        showToast(isUr ? 'سیٹنگز محفوظ ہو گئیں' : 'Settings saved and enforced');
        onSettingsChanged();
        await loadAll(true);
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleExportAuditCsv = () => {
    const header = ['Timestamp', 'Category', 'Action', 'Actor', 'Target'];
    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = filteredAudit.map((entry) => [
      new Date(entry.timestamp).toISOString(),
      entry.category,
      entry.action,
      entry.actor,
      entry.target || '',
    ]);
    const csv = [header, ...rows].map((r) => r.map(escape).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qrdrop-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const filteredTransfers = transfers.filter((tr) => {
    const q = transferSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      tr.fileName.toLowerCase().includes(q) ||
      tr.code.toLowerCase().includes(q) ||
      tr.senderDevice.toLowerCase().includes(q);
    if (!matchesSearch) return false;
    const ended = tr.status === 'expired' || tr.status === 'deleted' || now >= tr.expiresAt;
    if (transferFilter === 'active') return !ended;
    if (transferFilter === 'completed') return tr.downloadCount > 0;
    if (transferFilter === 'ended') return ended;
    return true;
  });

  const filteredUsers = usersList.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  const filteredAudit = auditLogs.filter((entry) => {
    if (auditCategory !== 'all' && entry.category !== auditCategory) return false;
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      entry.action.toLowerCase().includes(q) ||
      entry.actor.toLowerCase().includes(q) ||
      (entry.target || '').toLowerCase().includes(q)
    );
  });

  const sections: { id: AdminSection; label: string; icon: typeof Activity }[] = [
    { id: 'overview', label: isUr ? 'جائزہ' : 'Overview', icon: Activity },
    { id: 'transfers', label: isUr ? 'فائلیں' : 'Transfers', icon: FileText },
    { id: 'users', label: isUr ? 'صارفین' : 'Users', icon: Users },
    { id: 'settings', label: isUr ? 'سیٹنگز' : 'Settings', icon: Settings },
    { id: 'audit', label: isUr ? 'لاگز' : 'Audit Log', icon: ScrollText },
  ];

  const maxBreakdownCount = Math.max(
    1,
    ...(overview?.typeBreakdown.map((b) => b.count) || [1]),
  );

  if (loading) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F]">
        <Loader2 className="h-7 w-7 animate-spin text-[#1D4ED8]" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + Section Switcher */}
      <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
              <Shield className="h-3.5 w-3.5" />
              <span>{isUr ? 'ایڈمنسٹریشن کنسول' : 'Administration'}</span>
            </div>
            <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
              {isUr ? 'سسٹم کنٹرول پینل' : 'System Console'}
            </h1>
            <p className="mt-0.5 text-xs text-[#5B6678] dark:text-[#94A3B8]">
              {currentUser.email}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {toast && (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#D1FAE5] dark:bg-[#064E3B]/40 px-3 py-1.5 text-xs font-semibold text-[#065F46] dark:text-[#6EE7B7]">
                <Check className="h-3.5 w-3.5" />
                {toast}
              </span>
            )}
            <button
              type="button"
              onClick={() => loadAll(true)}
              disabled={refreshing}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#0F1521] px-3.5 py-2 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#EEF2F6] dark:hover:bg-[#1E293B]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{isUr ? 'ریفریش' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Scrollable horizontal section tabs */}
        <div className="mt-5 flex items-center gap-1 overflow-x-auto pb-1">
          {sections.map((s) => {
            const Icon = s.icon;
            const active = section === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSection(s.id)}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-[#5B6678] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 px-4 py-3 text-sm text-[#991B1B] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* 1. OVERVIEW */}
      {section === 'overview' && overview && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: isUr ? 'فعال ٹرانسفرز' : 'Active transfers',
                value: String(overview.activeTransfers),
                sub: `${overview.totalTransfers} ${isUr ? 'کل' : 'total'}`,
              },
              {
                label: isUr ? 'کل ڈاؤنلوڈز' : 'Total downloads',
                value: String(overview.totalDownloads),
                sub: `${overview.totalScans} ${isUr ? 'سکین' : 'scans'}`,
              },
              {
                label: isUr ? 'موجودہ اسٹوریج' : 'Storage in use',
                value: formatBytes(overview.activeStorageBytes),
                sub: `${isUr ? 'حد' : 'Limit'}: ${overview.settings.maxFileSizeMb} MB / file`,
              },
              {
                label: isUr ? 'صارفین / سیشن' : 'Users & sessions',
                value: String(overview.activeUsers),
                sub: `${overview.activeSessions} ${isUr ? 'فعال سیشن' : 'active sessions'}`,
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5"
              >
                <div className="text-xs font-medium text-[#5B6678] dark:text-[#94A3B8]">
                  {kpi.label}
                </div>
                <div dir="ltr" className="mt-2 font-mono text-2xl sm:text-3xl font-bold text-[#0F172A] dark:text-[#F1F5F9] tabular-nums">
                  {kpi.value}
                </div>
                <div className="mt-1 text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                  {kpi.sub}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* File type distribution */}
            <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-6">
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {isUr ? 'فائل اقسام کا خلاصہ' : 'File type breakdown'}
              </h2>

              {overview.typeBreakdown.length === 0 ? (
                <p className="mt-4 text-xs text-[#5B6678] dark:text-[#94A3B8]">
                  {isUr ? 'ابھی تک کوئی فائل اپلوڈ نہیں ہوئی۔' : 'No files uploaded yet in this server session.'}
                </p>
              ) : (
                <div className="mt-5 space-y-4">
                  {overview.typeBreakdown.map((bucket) => (
                    <div key={bucket.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">{bucket.label}</span>
                        <span className="text-[#5B6678] dark:text-[#94A3B8]">
                          {bucket.count} · {formatBytes(bucket.bytes)}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-[#1E293B]">
                        <div
                          className="h-full rounded-full bg-[#1D4ED8] transition-all duration-300"
                          style={{ width: `${Math.max(6, (bucket.count / maxBreakdownCount) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick operations */}
            <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-6 flex flex-col justify-between gap-5">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {isUr ? 'فوری انتظام' : 'Quick maintenance'}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#5B6678] dark:text-[#94A3B8]">
                  {isUr
                    ? 'معیاد ختم ہونے والی یا حذف شدہ فائلوں کا ریکارڈ فوری صاف کریں۔'
                    : 'Remove expired or deleted transfer entries immediately from server memory and temp storage.'}
                </p>

                <div className="mt-4 space-y-2 text-xs text-[#334155] dark:text-[#CBD5E1]">
                  <div className="flex items-center justify-between py-1.5 border-b border-[#EEF0F4] dark:border-[#1E293B]">
                    <span>{isUr ? 'عوامی اپلوڈز' : 'Public uploads'}</span>
                    <span className="font-semibold">
                      {overview.settings.allowPublicUploads ? (isUr ? 'فعال' : 'Enabled') : (isUr ? 'بند' : 'Paused')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-[#EEF0F4] dark:border-[#1E293B]">
                    <span>{isUr ? 'اپلوڈ کے لیے لاگ ان' : 'Require login to upload'}</span>
                    <span className="font-semibold">
                      {overview.settings.requireAuthForUpload ? (isUr ? 'لازمی' : 'Required') : (isUr ? 'نہیں' : 'Optional')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <span>{isUr ? 'ڈیفالٹ معیاد' : 'Default expiry'}</span>
                    <span dir="ltr" className="font-mono font-semibold tabular-nums">
                      {formatTtlLabel(overview.settings.defaultTtlMinutes, lang)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handlePurgeExpired}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0F172A] dark:bg-[#F1F5F9] px-4 py-2.5 text-xs font-semibold text-white dark:text-[#0F172A] hover:bg-[#1E293B] dark:hover:bg-white transition-colors"
              >
                <Trash2 className="h-4 w-4" />
                <span>{isUr ? 'پرانی فائلیں صاف کریں' : 'Purge Expired Transfers'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. TRANSFERS */}
      {section === 'transfers' && (
        <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EEF0F4] dark:border-[#1E293B]">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={transferSearch}
                onChange={(e) => setTransferSearch(e.target.value)}
                placeholder={isUr ? 'فائل نام یا کوڈ تلاش کریں…' : 'Search file name, code, or device…'}
                className="min-h-[42px] w-full rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#0F1521] pl-10 pr-4 text-xs text-[#0F172A] dark:text-[#F1F5F9] focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0F1521] p-1">
              {(['all', 'active', 'completed', 'ended'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTransferFilter(f)}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                    transferFilter === f
                      ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                      : 'text-[#5B6678] dark:text-[#94A3B8]'
                  }`}
                >
                  {f === 'all'
                    ? isUr ? 'تمام' : 'All'
                    : f === 'active'
                      ? isUr ? 'فعال' : 'Active'
                      : f === 'completed'
                        ? isUr ? 'مکمل' : 'Downloaded'
                        : isUr ? 'ختم شدہ' : 'Ended'}
                </button>
              ))}
            </div>
          </div>

          {filteredTransfers.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#5B6678] dark:text-[#94A3B8]">
              {isUr ? 'کوئی ٹرانسفر ریکارڈ نہیں ملا۔' : 'No matching transfers found.'}
            </div>
          ) : (
            <ul className="mt-2 divide-y divide-[#EEF0F4] dark:divide-[#1E293B]">
              {filteredTransfers.map((tr) => {
                const isDead = tr.status === 'expired' || tr.status === 'deleted' || now >= tr.expiresAt;
                return (
                  <li key={tr.code} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <FileTypeIcon mimeType={tr.mimeType} fileName={tr.fileName} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                          {tr.fileName}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                          <span dir="ltr" className="font-mono font-semibold text-[#334155] dark:text-[#CBD5E1]">
                            {formatCodeDisplay(tr.code)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatBytes(tr.size)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{tr.senderDevice}</span>
                          <span aria-hidden="true">·</span>
                          <span>{tr.scanCount} scans / {tr.downloadCount} downloads</span>
                          {!isDead && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {formatCountdown(tr.expiresAt, now)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isDead ? (
                        <span className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">
                          {tr.status === 'deleted' ? (isUr ? 'حذف شدہ' : 'Deleted') : (isUr ? 'معیاد ختم' : 'Expired')}
                        </span>
                      ) : confirmDeleteTransfer === tr.code ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleForceDeleteTransfer(tr.code)}
                            className="min-h-[36px] rounded-lg bg-[#B91C1C] px-3 text-xs font-semibold text-white"
                          >
                            {isUr ? 'حذف کریں' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTransfer(null)}
                            className="min-h-[36px] rounded-lg border border-[#E4E7EC] dark:border-[#232D3F] px-3 text-xs font-semibold"
                          >
                            {isUr ? 'منسوخ' : 'Cancel'}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleExtendTransfer(tr.code)}
                            className="min-h-[36px] rounded-lg border border-[#E4E7EC] dark:border-[#232D3F] px-3 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
                          >
                            +30m
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTransfer(tr.code)}
                            className="min-h-[36px] rounded-lg border border-[#FCA5A5]/70 dark:border-[#7F1D1D] px-3 text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/25"
                          >
                            {isUr ? 'حذف' : 'Delete'}
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* 3. USERS */}
      {section === 'users' && (
        <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-6">
          <div className="relative mb-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder={isUr ? 'نام یا ای میل تلاش کریں…' : 'Search users by name, email, or role…'}
              className="min-h-[42px] w-full rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#0F1521] pl-10 pr-4 text-xs text-[#0F172A] dark:text-[#F1F5F9] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <ul className="divide-y divide-[#EEF0F4] dark:divide-[#1E293B]">
            {filteredUsers.map((u) => {
              const isSelf = u.id === currentUser.id;
              return (
                <li key={u.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                        {u.name}
                      </span>
                      {isSelf && (
                        <span className="text-[11px] font-medium text-[#1D4ED8] dark:text-[#60A5FA]">
                          ({isUr ? 'آپ' : 'You'})
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                      <span>{u.email}</span>
                      <span aria-hidden="true">·</span>
                      <span className={u.role === 'admin' ? 'font-semibold text-[#1D4ED8] dark:text-[#60A5FA]' : ''}>
                        {u.role}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={u.status === 'suspended' ? 'font-semibold text-[#B91C1C] dark:text-[#FCA5A5]' : ''}>
                        {u.status}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeTime(u.lastLoginAt, lang)}</span>
                    </div>
                  </div>

                  {!isSelf && u.role !== 'guest' && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateUser(u.id, { role: u.role === 'admin' ? 'user' : 'admin' })
                        }
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E4E7EC] dark:border-[#232D3F] px-3 text-xs font-semibold hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>{u.role === 'admin' ? (isUr ? 'یوزر بنائیں' : 'Make user') : (isUr ? 'ایڈمن بنائیں' : 'Make admin')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateUser(u.id, {
                            status: u.status === 'active' ? 'suspended' : 'active',
                          })
                        }
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E4E7EC] dark:border-[#232D3F] px-3 text-xs font-semibold hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        <span>{u.status === 'active' ? (isUr ? 'معطل کریں' : 'Suspend') : (isUr ? 'بحال کریں' : 'Activate')}</span>
                      </button>

                      {confirmDeleteUser === u.id ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u.id)}
                          className="min-h-[36px] rounded-lg bg-[#B91C1C] px-3 text-xs font-semibold text-white"
                        >
                          {isUr ? 'پکا حذف' : 'Confirm'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUser(u.id)}
                          className="min-h-[36px] rounded-lg border border-[#FCA5A5]/70 dark:border-[#7F1D1D] px-3 text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5]"
                        >
                          {isUr ? 'حذف' : 'Delete'}
                        </button>
                      )}
                    </div>
                  )}

                  {!isSelf && u.role === 'guest' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteUser(u.id)}
                      className="min-h-[36px] rounded-lg border border-[#FCA5A5]/70 dark:border-[#7F1D1D] px-3 text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5] shrink-0"
                    >
                      {isUr ? 'سیشن ختم کریں' : 'Remove'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* 4. SETTINGS */}
      {section === 'settings' && settingsForm && (
        <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-7 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                {isUr ? 'زیادہ سے زیادہ فائل سائز' : 'Maximum upload size'}
              </label>
              <div className="mt-2 grid grid-cols-4 gap-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0F1521] p-1">
                {[10, 25, 50, 100].map((mb) => (
                  <button
                    key={mb}
                    type="button"
                    onClick={() => setSettingsForm({ ...settingsForm, maxFileSizeMb: mb })}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                      settingsForm.maxFileSizeMb === mb
                        ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                        : 'text-[#5B6678] dark:text-[#94A3B8]'
                    }`}
                  >
                    {mb} MB
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
                {isUr ? 'ڈیفالٹ معیاد' : 'Default expiry timer'}
              </label>
              <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0F1521] p-1">
                {([10, 60, 1440] as const).map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => setSettingsForm({ ...settingsForm, defaultTtlMinutes: min })}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold tabular-nums transition-colors whitespace-nowrap ${
                      settingsForm.defaultTtlMinutes === min
                        ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                        : 'text-[#5B6678] dark:text-[#94A3B8]'
                    }`}
                  >
                    {formatTtlLabel(min, lang)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-[#EEF0F4] dark:border-[#1E293B]">
            {[
              {
                key: 'allowPublicUploads' as const,
                title: isUr ? 'عوامی فائل اپلوڈز کی اجازت' : 'Allow public uploads',
                desc: isUr ? 'بند کرنے پر صرف ایڈمن نئی فائلیں اپلوڈ کر سکیں گے۔' : 'When off, only administrators can upload new files.',
              },
              {
                key: 'requireAuthForUpload' as const,
                title: isUr ? 'اپلوڈ کے لیے لاگ ان لازمی' : 'Require login to upload',
                desc: isUr ? 'فائل اپلوڈ کرنے سے پہلے صارف کو لاگ ان کرنا ہوگا۔' : 'Anonymous visitors can still scan and download files.',
              },
              {
                key: 'allowGuestDemo' as const,
                title: isUr ? 'ڈیمو گیسٹ لاگ ان کی اجازت' : 'Allow guest demo login',
                desc: isUr ? 'لاگ ان اسکرین پر ایک کلک ڈیمو گیسٹ بٹن دکھائیں۔' : 'Enables the one-click non-admin demo guest button on Sign in.',
              },
            ].map((toggle) => (
              <button
                key={toggle.key}
                type="button"
                role="switch"
                aria-checked={settingsForm[toggle.key]}
                onClick={() =>
                  setSettingsForm({ ...settingsForm, [toggle.key]: !settingsForm[toggle.key] })
                }
                className="flex w-full items-center justify-between gap-4 rounded-2xl bg-[#F8FAFC] dark:bg-[#0F1521] p-4 text-start hover:bg-[#F1F5F9] dark:hover:bg-[#1A2233] transition-colors"
              >
                <div>
                  <div className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {toggle.title}
                  </div>
                  <div className="mt-0.5 text-xs text-[#5B6678] dark:text-[#94A3B8]">
                    {toggle.desc}
                  </div>
                </div>
                <span
                  dir="ltr"
                  className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                    settingsForm[toggle.key] ? 'bg-[#1D4ED8]' : 'bg-[#CBD5E1] dark:bg-[#334155]'
                  }`}
                >
                  <span
                    className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                      settingsForm[toggle.key] ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5">
              {isUr ? 'مرمت یا اعلان کا پیغام (اختیاری)' : 'System announcement banner (optional)'}
            </label>
            <input
              type="text"
              value={settingsForm.maintenanceNotice}
              onChange={(e) => setSettingsForm({ ...settingsForm, maintenanceNotice: e.target.value.slice(0, 160) })}
              placeholder={isUr ? 'خالی چھوڑیں اگر کوئی اعلان نہ ہو' : 'Leave empty for no banner'}
              className="min-h-[46px] w-full rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F1521] px-4 text-sm text-[#0F172A] dark:text-[#F1F5F9] focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleSaveSettings}
            disabled={savingSettings}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors disabled:opacity-60"
          >
            {savingSettings ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            <span>{isUr ? 'سیٹنگز محفوظ کریں' : 'Save settings'}</span>
          </button>
        </div>
      )}

      {/* 5. AUDIT LOG */}
      {section === 'audit' && (
        <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EEF0F4] dark:border-[#1E293B]">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder={isUr ? 'لاگ تلاش کریں…' : 'Search events…'}
                className="min-h-[40px] w-full rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#0F1521] pl-10 pr-4 text-xs text-[#0F172A] dark:text-[#F1F5F9]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0F1521] p-1">
                {(['all', 'auth', 'transfer', 'admin', 'system'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setAuditCategory(cat)}
                    className={`min-h-[32px] rounded-lg px-2.5 text-xs font-semibold capitalize transition-colors ${
                      auditCategory === cat
                        ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                        : 'text-[#5B6678] dark:text-[#94A3B8]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleExportAuditCsv}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] px-3.5 py-2 text-xs font-semibold hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {filteredAudit.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#5B6678] dark:text-[#94A3B8]">
              {isUr ? 'کوئی لاگ موجود نہیں۔' : 'No audit events match your filter.'}
            </div>
          ) : (
            <ul className="mt-2 divide-y divide-[#EEF0F4] dark:divide-[#1E293B]">
              {filteredAudit.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-4 py-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                      {entry.action}
                      {entry.target && (
                        <span className="font-normal text-[#5B6678] dark:text-[#94A3B8]">
                          {' '}· {entry.target}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#5B6678] dark:text-[#94A3B8]">
                      {entry.category} · {entry.actor}
                    </div>
                  </div>
                  <span dir="ltr" className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8] shrink-0 tabular-nums">
                    {formatClockTime(entry.timestamp)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
