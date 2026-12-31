import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import {
  Check,
  Clock,
  Copy as CopyIcon,
  Download,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Loader2,
  Lock,
  Palette,
  Plus,
  QrCode,
  Share2,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import type { Copy } from '../lib/i18n.ts';
import {
  formatBytes,
  formatClockTime,
  formatCodeDisplay,
  formatCountdown,
  getDeviceLabel,
  getShortFileExtension,
} from '../lib/format.ts';
import { useTransferSocket } from '../hooks/useTransferSocket.ts';
import { FileTypeIcon } from './FileTypeIcon.tsx';
import { MatrixTransferLoader } from './MatrixLoader.tsx';
import {
  QrDesignerControls,
  StyledQrCanvas,
  exportStyledQrPng,
} from './StyledQrCode.tsx';
import type { QrDesignConfig } from './StyledQrCode.tsx';
import type { HistoryItem, Language, SystemSettings, TransferInfo, UploadResponse } from '../types.ts';

interface Props {
  t: Copy;
  lang: Language;
  activeTransfer: TransferInfo | null;
  activeDeleteToken: string | null;
  authToken?: string | null;
  systemSettings?: SystemSettings | null;
  qrDesign: QrDesignConfig;
  onChangeQrDesign: (next: QrDesignConfig) => void;
  onTransferCreated: (transfer: TransferInfo, deleteToken: string) => void;
  onTransferUpdated: (transfer: TransferInfo) => void;
  onClearActive: () => void;
  onRecordHistory: (item: HistoryItem) => void;
  onOpenAuth?: () => void;
}

export function SendView({
  t,
  lang,
  activeTransfer,
  activeDeleteToken,
  authToken,
  systemSettings,
  qrDesign,
  onChangeQrDesign,
  onTransferCreated,
  onTransferUpdated,
  onClearActive,
  onRecordHistory,
  onOpenAuth,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const maxSizeMb = systemSettings?.maxFileSizeMb ?? 50;
  const maxBytes = maxSizeMb * 1024 * 1024;

  const [isDragging, setIsDragging] = useState(false);
  const [oneTime, setOneTime] = useState(false);
  const [pinEnabled, setPinEnabled] = useState(false);
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [ttlMinutes, setTtlMinutes] = useState<15 | 30 | 60>(
    systemSettings?.defaultTtlMinutes ?? 30,
  );
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [uploadingName, setUploadingName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [showQrDesigner, setShowQrDesigner] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [now, setNow] = useState(Date.now());

  // Subscribe to real-time WebSocket updates for the active transfer
  useTransferSocket({
    code: activeTransfer?.code ?? null,
    onUpdate: (updated) => {
      onTransferUpdated(updated);
    },
  });

  // Live countdown ticker
  useEffect(() => {
    if (!activeTransfer) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeTransfer]);

  const shareUrl = activeTransfer
    ? `${window.location.origin}/?receive=${activeTransfer.code}`
    : '';

  const uploadFile = (file: File) => {
    setError(null);
    if (file.size > maxBytes) {
      setError(
        lang === 'ur'
          ? `فائل ${maxSizeMb} MB سے بڑی ہے۔ براہ کرم چھوٹی فائل منتخب کریں۔`
          : `File exceeds the ${maxSizeMb} MB limit set by admin.`,
      );
      return;
    }
    if (file.size === 0) {
      setError(t.uploadFailed);
      return;
    }

    if (pinEnabled && !/^\d{4,6}$/.test(pin)) {
      setError(t.pinInvalid);
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('oneTime', String(oneTime));
    formData.append('ttlMinutes', String(ttlMinutes));
    formData.append('senderDevice', getDeviceLabel());
    if (pinEnabled) {
      formData.append('pin', pin);
    }

    setUploading(true);
    setUploadProgress(0);
    setUploadedBytes(0);
    setTotalBytes(file.size);
    setUploadingName(file.name);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/transfers');
    if (authToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);
    }

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setUploadedBytes(ev.loaded);
        setTotalBytes(ev.total);
        setUploadProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    xhr.onload = () => {
      setUploading(false);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as UploadResponse;
          setPin('');
          setPinEnabled(false);
          onTransferCreated(data.transfer, data.deleteToken);
          onRecordHistory({
            id: `sent-${data.transfer.code}`,
            direction: 'sent',
            code: data.transfer.code,
            fileName: data.transfer.fileName,
            mimeType: data.transfer.mimeType,
            size: data.transfer.size,
            timestamp: data.transfer.createdAt,
            status: 'active',
            deleteToken: data.deleteToken,
            expiresAt: data.transfer.expiresAt,
          });
        } catch {
          setError(t.uploadFailed);
        }
      } else if (xhr.status === 400) {
        try {
          const errBody = JSON.parse(xhr.responseText) as { error?: string };
          setError(errBody.error === 'INVALID_PIN' ? t.pinInvalid : t.uploadFailed);
        } catch {
          setError(t.uploadFailed);
        }
      } else if (xhr.status === 413) {
        setError(
          lang === 'ur'
            ? `فائل ${maxSizeMb} MB سے بڑی ہے۔`
            : `File exceeds the ${maxSizeMb} MB limit.`,
        );
      } else if (xhr.status === 401) {
        setError(
          lang === 'ur'
            ? 'اپلوڈ کرنے کے لیے لاگ ان کرنا لازمی ہے۔'
            : 'Please sign in before uploading files.',
        );
        onOpenAuth?.();
      } else if (xhr.status === 403) {
        setError(
          lang === 'ur'
            ? 'نئی فائلیں اپلوڈ کرنا فی الحال ایڈمن کی جانب سے بند ہے۔'
            : 'New public uploads are currently paused by the administrator.',
        );
      } else {
        setError(t.uploadFailed);
      }
    };

    xhr.onerror = () => {
      setUploading(false);
      setError(t.uploadFailed);
    };

    xhr.send(formData);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) uploadFile(file);
  };

  const handleCopy = async (kind: 'code' | 'link', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(kind);
      setTimeout(() => setCopiedKey((prev) => (prev === kind ? null : prev)), 2000);
    } catch {
      // Clipboard blocked in some contexts
    }
  };

  const handleShare = async () => {
    if (!activeTransfer || !shareUrl) return;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: activeTransfer.fileName,
          text: `${t.appName}: ${formatCodeDisplay(activeTransfer.code)}`,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or share failed; fall back to copy
      }
    }
    handleCopy('link', shareUrl);
  };

  const handleDelete = async () => {
    if (!activeTransfer || !activeDeleteToken || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/transfers/${encodeURIComponent(activeTransfer.code)}`, {
        method: 'DELETE',
        headers: { 'X-Delete-Token': activeDeleteToken },
      });
      if (res.ok) {
        const data = (await res.json()) as { transfer: TransferInfo };
        onTransferUpdated(data.transfer);
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveQr = () => {
    if (!shareUrl || !activeTransfer) return;
    exportStyledQrPng(shareUrl, qrDesign, `qrdrop-${activeTransfer.code}.png`);
  };

  // Active QR Transfer Screen
  if (activeTransfer) {
    const isDead =
      activeTransfer.status === 'expired' ||
      activeTransfer.status === 'deleted' ||
      now >= activeTransfer.expiresAt;
    const ext = getShortFileExtension(activeTransfer.fileName, activeTransfer.mimeType);

    let statusLabel = t.statusWaiting;
    let statusTone = 'text-[#475569] dark:text-[#CBD5E1] bg-[#F1F5F9] dark:bg-[#1E293B]';
    if (activeTransfer.status === 'deleted') {
      statusLabel = t.statusDeleted;
      statusTone = 'text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEE2E2] dark:bg-[#7F1D1D]/30';
    } else if (activeTransfer.status === 'expired' || now >= activeTransfer.expiresAt) {
      statusLabel = t.statusExpired;
      statusTone = 'text-[#92400E] dark:text-[#FCD34D] bg-[#FEF3C7] dark:bg-[#78350F]/30';
    } else if (activeTransfer.status === 'completed') {
      statusLabel = t.statusCompleted;
      statusTone = 'text-[#065F46] dark:text-[#6EE7B7] bg-[#D1FAE5] dark:bg-[#064E3B]/40';
    } else if (activeTransfer.status === 'downloading') {
      statusLabel = t.statusDownloading;
      statusTone = 'text-[#1E40AF] dark:text-[#93C5FD] bg-[#DBEAFE] dark:bg-[#1E3A8A]/40';
    } else if (activeTransfer.status === 'scanned') {
      statusLabel = t.statusScanned;
      statusTone = 'text-[#1E40AF] dark:text-[#93C5FD] bg-[#DBEAFE] dark:bg-[#1E3A8A]/40';
    }

    const eventLabel = (type: TransferInfo['events'][number]['type']) => {
      switch (type) {
        case 'created':
          return t.eventCreated;
        case 'scanned':
          return t.eventScanned;
        case 'unlocked':
          return t.eventUnlocked;
        case 'downloading':
          return t.eventDownloading;
        case 'completed':
          return t.eventCompleted;
        case 'deleted':
          return t.eventDeleted;
        case 'expired':
          return t.eventExpired;
      }
    };

    return (
      <div className="space-y-5">
        <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-7">
          {/* Top row: File info + Live status */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#EEF0F4] dark:border-[#1E293B]">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <FileTypeIcon mimeType={activeTransfer.mimeType} fileName={activeTransfer.fileName} />
              <div className="min-w-0 flex-1">
                <h2 className="text-base sm:text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                  {activeTransfer.fileName}
                </h2>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                  <span>{ext}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatBytes(activeTransfer.size)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {activeTransfer.downloadCount} {t.downloads}
                  </span>
                  {activeTransfer.oneTime && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{t.oneTimeBadge}</span>
                    </>
                  )}
                  {activeTransfer.protected && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                        <Lock className="h-3 w-3 shrink-0" />
                        <span>{t.pinBadge}</span>
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold shrink-0 ${statusTone}`}>
              {activeTransfer.status === 'completed' ? (
                <Check className="h-3.5 w-3.5 shrink-0" />
              ) : activeTransfer.status === 'downloading' ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : (
                <QrCode className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="whitespace-nowrap">{statusLabel}</span>
            </div>
          </div>

          {/* QR Display + Code */}
          <div className="mt-6 flex flex-col items-center text-center">
            <h3 className="text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {isDead ? (activeTransfer.status === 'deleted' ? t.deleted : t.expired) : t.qrReadyTitle}
            </h3>
            <p className="mt-1 max-w-md text-sm text-[#5B6678] dark:text-[#94A3B8]">
              {isDead
                ? activeTransfer.status === 'deleted'
                  ? t.fileDeletedDesc
                  : t.fileExpiredDesc
                : t.qrInstruction}
            </p>

            {/* High-contrast white QR frame with custom user-designed shape & colors */}
            <div className={`mt-5 rounded-3xl bg-white p-4 shadow-sm border border-[#E4E7EC] ${isDead ? 'opacity-30 grayscale' : ''}`}>
              <StyledQrCanvas
                value={shareUrl}
                design={qrDesign}
                className="h-56 w-56 sm:h-64 sm:w-64"
              />
            </div>

            {!isDead && (
              <button
                type="button"
                onClick={() => setShowQrDesigner((prev) => !prev)}
                className="mt-3.5 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#1A2233] px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] transition-colors hover:bg-[#EEF2F6] dark:hover:bg-[#232D3F]"
              >
                <Palette className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
                <span>
                  {showQrDesigner
                    ? lang === 'ur' ? 'ڈیزائن پینل چھپائیں' : 'Hide QR designer'
                    : lang === 'ur' ? 'کیو آر کی شکل بدلیں' : 'Reshape QR code'}
                </span>
              </button>
            )}

            {!isDead && showQrDesigner && (
              <QrDesignerControls
                design={qrDesign}
                onChange={onChangeQrDesign}
                lang={lang}
              />
            )}

            {/* 6-character manual pairing code */}
            {!isDead && (
              <div className="mt-5 w-full max-w-xs">
                <div className="text-xs text-[#5B6678] dark:text-[#94A3B8]">{t.manualCodeLabel}</div>
                <div
                  dir="ltr"
                  className="mt-1.5 font-mono text-3xl font-bold tracking-[0.18em] text-[#0F172A] dark:text-[#F1F5F9] tabular-nums select-all"
                >
                  {formatCodeDisplay(activeTransfer.code)}
                </div>
                <div className="mt-2 flex items-center justify-center gap-1.5 text-xs text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {t.expiresIn}: {formatCountdown(activeTransfer.expiresAt, now)}
                  </span>
                </div>
                {activeTransfer.protected && (
                  <p className="mt-3 flex items-start justify-center gap-1.5 rounded-xl bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 px-3 py-2 text-[11px] font-medium leading-snug text-[#1E40AF] dark:text-[#93C5FD]">
                    <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{t.pinShareNote}</span>
                  </p>
                )}
              </div>
            )}

            {/* Primary action buttons */}
            <div className="mt-6 grid w-full max-w-md grid-cols-2 sm:grid-cols-3 gap-2.5">
              {!isDead && (
                <>
                  <button
                    type="button"
                    onClick={() => handleCopy('code', activeTransfer.code)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#1A2233] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] transition-colors hover:bg-[#EEF2F6] dark:hover:bg-[#232D3F]"
                  >
                    {copiedKey === 'code' ? (
                      <Check className="h-4 w-4 text-[#047857] dark:text-[#6EE7B7]" />
                    ) : (
                      <CopyIcon className="h-4 w-4" />
                    )}
                    <span className="whitespace-nowrap">
                      {copiedKey === 'code' ? t.copied : t.copyCode}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShare}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] active:scale-[0.98]"
                  >
                    <Share2 className="h-4 w-4" />
                    <span className="whitespace-nowrap">
                      {copiedKey === 'link' ? t.copied : t.shareLink}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveQr}
                    className="col-span-2 sm:col-span-1 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#1A2233] px-3 py-2 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] transition-colors hover:bg-[#EEF2F6] dark:hover:bg-[#232D3F]"
                  >
                    <ImageIcon className="h-4 w-4" />
                    <span className="whitespace-nowrap">QR PNG</span>
                  </button>
                </>
              )}
            </div>

            {/* Bottom controls: New transfer & Delete */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3 pt-5 w-full border-t border-[#EEF0F4] dark:border-[#1E293B]">
              <button
                type="button"
                onClick={onClearActive}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0F172A] dark:bg-[#F1F5F9] px-5 py-2.5 text-sm font-semibold text-white dark:text-[#0F172A] transition-colors hover:bg-[#1E293B] dark:hover:bg-white active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" />
                <span>{t.newTransfer}</span>
              </button>

              {!isDead && activeDeleteToken && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#FCA5A5]/70 dark:border-[#7F1D1D] px-4 py-2.5 text-sm font-medium text-[#B91C1C] dark:text-[#FCA5A5] transition-colors hover:bg-[#FEF2F2] dark:hover:bg-[#7F1D1D]/25 disabled:opacity-50"
                >
                  {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  <span>{deleting ? t.deleting : t.deleteNow}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Real-time transfer event timeline */}
        <div className="rounded-2xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EEF0F4] dark:border-[#1E293B]">
            <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              {t.liveActivity}
            </h3>
            <span className="text-xs text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
              {activeTransfer.scanCount} {t.scans} · {activeTransfer.downloadCount} {t.downloads}
            </span>
          </div>

          <ul className="mt-3 divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
            {[...activeTransfer.events].reverse().map((ev) => (
              <li key={ev.id} className="flex items-center justify-between gap-3 py-2.5 text-xs sm:text-sm">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F1F5F9] dark:bg-[#1E293B] text-[#475569] dark:text-[#CBD5E1]">
                    {ev.type === 'completed' ? (
                      <Check className="h-3.5 w-3.5 text-[#047857] dark:text-[#6EE7B7]" />
                    ) : ev.type === 'downloading' ? (
                      <Download className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-[#93C5FD]" />
                    ) : ev.type === 'scanned' ? (
                      <QrCode className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-[#93C5FD]" />
                    ) : ev.type === 'unlocked' ? (
                      <Unlock className="h-3.5 w-3.5 text-[#047857] dark:text-[#6EE7B7]" />
                    ) : ev.type === 'deleted' ? (
                      <Trash2 className="h-3.5 w-3.5 text-[#B91C1C] dark:text-[#FCA5A5]" />
                    ) : ev.type === 'expired' ? (
                      <Clock className="h-3.5 w-3.5 text-[#B45309] dark:text-[#FCD34D]" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <div className="min-w-0 truncate text-[#0F172A] dark:text-[#E2E8F0]">
                    <span>{eventLabel(ev.type)}</span>
                    {ev.device && (
                      <span className="text-[#5B6678] dark:text-[#94A3B8]">
                        {' '}· {ev.device}
                      </span>
                    )}
                  </div>
                </div>
                <span dir="ltr" className="shrink-0 font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8] tabular-nums">
                  {formatClockTime(ev.timestamp)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  // Upload screen
  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-7">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
          {t.sendHeading}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[#5B6678] dark:text-[#94A3B8]">
          {t.sendSubheading}
        </p>

        {/* Hidden file inputs */}
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={handleFileChange}
        />
        <input
          ref={pdfInputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={handleFileChange}
        />

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!uploading) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mt-5 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-10 sm:py-12 text-center transition-colors ${
            isDragging
              ? 'border-[#1D4ED8] bg-[#EFF6FF] dark:bg-[#1E3A8A]/20'
              : 'border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F1521]'
          }`}
        >
          {uploading ? (
            <div className="w-full max-w-sm space-y-5">
              <div className="flex justify-center">
                <MatrixTransferLoader progress={uploadProgress} complete={uploadProgress >= 100} size="md" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                  {uploadingName}
                </div>
                <div className="mt-1 text-xs text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                  {t.uploadingLabel} {uploadProgress}% · {formatBytes(uploadedBytes)} / {formatBytes(totalBytes)}
                </div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                <div
                  className="h-full rounded-full bg-[#1D4ED8] transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          ) : (
            <>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1D4ED8]/10 text-[#1D4ED8] dark:bg-[#3B82F6]/15 dark:text-[#93C5FD]">
                <Upload className="h-7 w-7" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                {t.dropTitle}
              </h2>
              <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#5B6678] dark:text-[#94A3B8]">
                {t.dropHint}
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3 w-full">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[48px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] active:scale-[0.98] whitespace-nowrap"
                >
                  <Upload className="h-4 w-4 shrink-0" />
                  <span>{t.chooseFile}</span>
                </button>
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="inline-flex min-h-[48px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#131926] px-5 py-3 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] active:scale-[0.98] whitespace-nowrap"
                >
                  <FileText className="h-4 w-4 shrink-0 text-[#DC2626] dark:text-[#FCA5A5]" />
                  <span>{t.choosePdfQuick}</span>
                </button>
              </div>
            </>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 px-4 py-3 text-sm text-[#991B1B] dark:text-[#FCA5A5]"
          >
            {error}
          </div>
        )}

        {/* Transfer options */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5 border-t border-[#EEF0F4] dark:border-[#1E293B]">
          {/* Expiry selector */}
          <div>
            <div className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
              {t.expiryLabel}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0F1521] p-1">
              {([15, 30, 60] as const).map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setTtlMinutes(mins)}
                  className={`min-h-[38px] rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors tabular-nums whitespace-nowrap ${
                    ttlMinutes === mins
                      ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                      : 'text-[#5B6678] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  {mins} {t.minutes}
                </button>
              ))}
            </div>
          </div>

          {/* One-time transfer switch */}
          <button
            type="button"
            role="switch"
            aria-checked={oneTime}
            onClick={() => setOneTime((prev) => !prev)}
            className="flex min-h-[44px] items-start justify-between gap-3 rounded-xl bg-[#F8FAFC] dark:bg-[#0F1521] px-3.5 py-2.5 text-start transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[#1A2233]"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8] dark:text-[#60A5FA]" />
                <span>{t.oneTimeLabel}</span>
              </div>
              <div className="mt-0.5 text-[11px] leading-snug text-[#5B6678] dark:text-[#94A3B8]">
                {t.oneTimeDesc}
              </div>
            </div>
            <span
              dir="ltr"
              className={`mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                oneTime ? 'bg-[#1D4ED8]' : 'bg-[#CBD5E1] dark:bg-[#334155]'
              }`}
            >
              <span
                className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                  oneTime ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </span>
          </button>

          {/* Optional 4–6 digit PIN lock */}
          <div className="sm:col-span-2 rounded-xl bg-[#F8FAFC] dark:bg-[#0F1521] px-3.5 py-3 space-y-3">
            <button
              type="button"
              role="switch"
              aria-checked={pinEnabled}
              onClick={() => {
                setPinEnabled((prev) => {
                  const next = !prev;
                  if (!next) {
                    setPin('');
                    if (error === t.pinInvalid) setError(null);
                  }
                  return next;
                });
              }}
              className="flex min-h-[36px] w-full items-start justify-between gap-3 text-start"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8] dark:text-[#60A5FA]" />
                  <span>{t.pinLockLabel}</span>
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-[#5B6678] dark:text-[#94A3B8]">
                  {t.pinLockDesc}
                </div>
              </div>
              <span
                dir="ltr"
                className={`mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  pinEnabled ? 'bg-[#1D4ED8]' : 'bg-[#CBD5E1] dark:bg-[#334155]'
                }`}
              >
                <span
                  className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                    pinEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>

            {pinEnabled && (
              <div className="pt-1">
                <div className="relative flex items-center max-w-xs">
                  <input
                    id="transfer-pin-input"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    dir="ltr"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => {
                      const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setPin(digitsOnly);
                      if (error === t.pinInvalid) setError(null);
                    }}
                    placeholder={t.pinPlaceholder}
                    autoComplete="new-password"
                    className="min-h-[44px] w-full rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#131926] pl-4 pr-20 font-mono text-base font-semibold tracking-[0.22em] text-[#0F172A] dark:text-[#F1F5F9] placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:tracking-normal placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
                  />
                  <span
                    dir="ltr"
                    className="pointer-events-none absolute right-11 text-[11px] font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]"
                  >
                    {pin.length}/6
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPin((p) => !p)}
                    aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                    className="absolute right-1.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                  >
                    {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-[#5B6678] dark:text-[#94A3B8]">
                  {t.pinShareNote}
                </p>
              </div>
            )}
          </div>
        </div>

        <p className="mt-4 text-center text-xs text-[#64748B] dark:text-[#94A3B8]">
          {t.privacyNote} · {lang === 'ur' ? 'زیادہ سے زیادہ 50 MB' : 'Max 50 MB'}
        </p>
      </div>
    </div>
  );
}
