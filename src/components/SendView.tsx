import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import {
  BellRing,
  Check,
  Clock,
  Copy as CopyIcon,
  Download,
  Eye,
  EyeOff,
  FileText,
  FolderArchive,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Lock,
  Palette,
  Plus,
  QrCode,
  Radio,
  Share2,
  Shield,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import type { Copy } from '../lib/i18n.ts';
import {
  formatBytes,
  formatClockTime,
  formatCodeDisplay,
  formatCountdown,
  formatEta,
  formatShortTime,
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
import { buildClientZip, encryptFilePayload, isE2EESupported } from '../lib/e2ee.ts';
import {
  buildAirGapPackage,
  compressForAirGap,
  isAirGapSupported,
} from '../lib/airgap.ts';
import type { AirGapPackage } from '../lib/airgap.ts';
import { AirGapSenderCard } from './AirGapQr.tsx';
import type {
  HistoryItem,
  Language,
  SystemSettings,
  TransferInfo,
  TransferProgressPayload,
  TransferReadReceiptPayload,
  UploadResponse,
} from '../types.ts';

interface Props {
  t: Copy;
  lang: Language;
  activeTransfer: TransferInfo | null;
  activeDeleteToken: string | null;
  activeEncryptionKey?: string | null;
  activeLocalDisplayName?: string | null;
  authToken?: string | null;
  systemSettings?: SystemSettings | null;
  qrDesign: QrDesignConfig;
  onChangeQrDesign: (next: QrDesignConfig) => void;
  onTransferCreated: (
    transfer: TransferInfo,
    deleteToken: string,
    encryptionKey?: string | null,
    localDisplayName?: string | null,
  ) => void;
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
  activeEncryptionKey,
  activeLocalDisplayName,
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
  const e2eeSupported = isE2EESupported();
  const airGapSupported = isAirGapSupported();

  const MAX_BUNDLE_FILES = 20;

  const [isDragging, setIsDragging] = useState(false);
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [bundleName, setBundleName] = useState('');
  const [isBundlingUpload, setIsBundlingUpload] = useState(false);
  const [encryptingPhase, setEncryptingPhase] = useState(false);
  const [e2eeEnabled, setE2eeEnabled] = useState<boolean>(e2eeSupported);
  const [airGapEnabled, setAirGapEnabled] = useState(false);
  const [airGapPkg, setAirGapPkg] = useState<AirGapPackage | null>(null);
  const [airGapPendingFile, setAirGapPendingFile] = useState<{
    file: File;
    originalBytes: number;
    compressedBytes: number;
  } | null>(null);
  const [airGapPin, setAirGapPin] = useState('');
  const [airGapBuilding, setAirGapBuilding] = useState(false);
  const [airGapNotice, setAirGapNotice] = useState<string | null>(null);
  const [expiryMode, setExpiryMode] = useState<'one-time' | 10 | 60 | 1440>(
    systemSettings?.defaultTtlMinutes ?? 60,
  );
  const [pinEnabled, setPinEnabled] = useState(false);
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [uploadingName, setUploadingName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [blurProtected, setBlurProtected] = useState(false);
  const [liveProgress, setLiveProgress] = useState<TransferProgressPayload | null>(null);
  const [readReceipt, setReadReceipt] = useState<TransferReadReceiptPayload | null>(null);
  const [showQrDesigner, setShowQrDesigner] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | 'key' | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [now, setNow] = useState(Date.now());

  // Sync live progress & read receipt when active transfer changes or reconnects
  useEffect(() => {
    if (!activeTransfer) {
      setLiveProgress(null);
      setReadReceipt(null);
      return;
    }
    setLiveProgress(activeTransfer.downloadProgress ?? null);
    if (activeTransfer.openedAt || activeTransfer.destroyedAt) {
      setReadReceipt({
        code: activeTransfer.code,
        openedAt: activeTransfer.openedAt ?? activeTransfer.destroyedAt ?? activeTransfer.createdAt,
        destroyedAt: activeTransfer.destroyedAt,
        device: activeTransfer.lastReceiverDevice,
        oneTime: activeTransfer.oneTime,
      });
    } else {
      setReadReceipt(null);
    }
  }, [activeTransfer?.code, activeTransfer?.openedAt, activeTransfer?.destroyedAt]);

  // Subscribe to real-time WebSocket updates, progress relay, and read receipts
  useTransferSocket({
    code: activeTransfer?.code ?? null,
    onUpdate: (updated) => {
      onTransferUpdated(updated);
    },
    onProgress: (progress) => {
      setLiveProgress(progress);
    },
    onReadReceipt: (receipt) => {
      setReadReceipt((prev) => ({
        ...prev,
        ...receipt,
        openedAt: prev?.openedAt || receipt.openedAt,
        destroyedAt: receipt.destroyedAt ?? prev?.destroyedAt,
      }));
    },
  });

  // Live countdown ticker
  useEffect(() => {
    if (!activeTransfer) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeTransfer]);

  // Decryption key is placed strictly in URL fragment (#k=...) — never sent to HTTP server
  const shareUrl = activeTransfer
    ? `${window.location.origin}/?receive=${activeTransfer.code}${
        activeTransfer.encrypted && activeEncryptionKey ? `#k=${activeEncryptionKey}` : ''
      }`
    : '';

  const uploadFiles = async (filesToSend: File[]) => {
    setError(null);
    if (filesToSend.length === 0) return;

    if (filesToSend.length > MAX_BUNDLE_FILES) {
      setError(t.bundleMaxFilesError);
      return;
    }

    const combinedBytes = filesToSend.reduce((acc, f) => acc + f.size, 0);
    if (combinedBytes > maxBytes) {
      setError(
        lang === 'ur'
          ? `فائلوں کا کل سائز ${maxSizeMb} MB سے زیادہ ہے۔`
          : `Combined file size exceeds the ${maxSizeMb} MB limit set by admin.`,
      );
      return;
    }
    if (combinedBytes === 0) {
      setError(t.uploadFailed);
      return;
    }

    if (pinEnabled && !/^\d{4,6}$/.test(pin)) {
      setError(t.pinInvalid);
      return;
    }

    setAirGapNotice(null);
    const isMulti = filesToSend.length > 1;
    const useE2EE = e2eeEnabled && e2eeSupported;
    const displayLabel = isMulti
      ? `${bundleName.trim() || 'QRDrop-Bundle'}.zip`
      : filesToSend[0].name;

    setUploading(true);
    setIsBundlingUpload(isMulti);
    setEncryptingPhase(useE2EE);
    setUploadProgress(0);
    setUploadedBytes(0);
    setTotalBytes(combinedBytes);
    setUploadingName(
      isMulti ? `${displayLabel} (${filesToSend.length} ${t.bundleFilesLabel})` : displayLabel,
    );

    const formData = new FormData();
    let generatedKey: string | null = null;
    let localMetaMime = isMulti ? 'application/zip' : filesToSend[0].type || 'application/octet-stream';
    let localMetaName = displayLabel;

    try {
      if (useE2EE) {
        let sourceBlob: Blob;
        let bundleEntries: string[] | undefined;

        if (isMulti) {
          const clientZip = await buildClientZip(filesToSend, bundleName.trim() || undefined);
          sourceBlob = clientZip.blob;
          localMetaName = clientZip.fileName;
          localMetaMime = 'application/zip';
          bundleEntries = clientZip.entryNames;
        } else {
          sourceBlob = filesToSend[0];
        }

        const { encryptedBlob, keyBase64Url } = await encryptFilePayload(sourceBlob, {
          name: localMetaName,
          mimeType: localMetaMime,
          bundleCount: isMulti ? filesToSend.length : undefined,
          bundleFiles: bundleEntries,
        });

        if (encryptedBlob.size > maxBytes) {
          setUploading(false);
          setIsBundlingUpload(false);
          setEncryptingPhase(false);
          setError(
            lang === 'ur'
              ? `انکرپٹڈ فائل کا سائز ${maxSizeMb} MB سے زیادہ ہے۔`
              : `Encrypted payload exceeds the ${maxSizeMb} MB limit.`,
          );
          return;
        }

        generatedKey = keyBase64Url;
        setTotalBytes(encryptedBlob.size);
        formData.append('file', encryptedBlob, 'encrypted.qrenc');
        formData.append('encrypted', 'true');
      } else if (isMulti) {
        for (const f of filesToSend) {
          formData.append('files', f);
        }
        if (bundleName.trim()) {
          formData.append('bundleName', bundleName.trim());
        }
      } else {
        formData.append('file', filesToSend[0]);
      }
    } catch {
      setUploading(false);
      setIsBundlingUpload(false);
      setEncryptingPhase(false);
      setError(t.e2eeUnavailable);
      return;
    }

    setEncryptingPhase(false);

    const isOneTimeMode = expiryMode === 'one-time';
    formData.append('oneTime', String(isOneTimeMode));
    formData.append('ttlMinutes', String(isOneTimeMode ? 1440 : expiryMode));
    formData.append('blurProtected', String(blurProtected));
    formData.append('senderDevice', getDeviceLabel());
    if (pinEnabled) {
      formData.append('pin', pin);
    }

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
      setIsBundlingUpload(false);
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as UploadResponse;
          setPin('');
          setPinEnabled(false);
          setQueuedFiles([]);
          setBundleName('');
          onTransferCreated(data.transfer, data.deleteToken, generatedKey, localMetaName);
          onRecordHistory({
            id: `sent-${data.transfer.code}`,
            direction: 'sent',
            code: data.transfer.code,
            fileName: useE2EE ? localMetaName : data.transfer.fileName,
            mimeType: useE2EE ? localMetaMime : data.transfer.mimeType,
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
          if (errBody.error === 'INVALID_PIN') setError(t.pinInvalid);
          else if (errBody.error === 'TOO_MANY_FILES') setError(t.bundleMaxFilesError);
          else setError(t.uploadFailed);
        } catch {
          setError(t.uploadFailed);
        }
      } else if (xhr.status === 413) {
        setError(
          lang === 'ur'
            ? `فائلوں کا سائز ${maxSizeMb} MB سے زیادہ ہے۔`
            : `Combined size exceeds the ${maxSizeMb} MB limit.`,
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
      setIsBundlingUpload(false);
      setError(t.uploadFailed);
    };

    xhr.send(formData);
  };

  const handleStartAirGap = async () => {
    if (!airGapPendingFile || airGapBuilding) return;
    const chosenPin = airGapPin.trim();
    if (!/^\d{4,6}$/.test(chosenPin)) {
      setError(t.airGapPinRequired);
      return;
    }
    setError(null);
    setAirGapBuilding(true);
    try {
      const pkg = await buildAirGapPackage(airGapPendingFile.file, chosenPin);
      setAirGapPkg(pkg);
      setAirGapPendingFile(null);
      setAirGapPin('');
    } catch {
      setError(t.e2eeUnavailable);
    } finally {
      setAirGapBuilding(false);
    }
  };

  const handleIncomingFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const picked = Array.from(fileList);
    setAirGapNotice(null);

    // Zero-Server Air-Gap check when enabled for a single file
    if (queuedFiles.length === 0 && picked.length === 1 && airGapEnabled && airGapSupported) {
      try {
        const result = await compressForAirGap(picked[0]);
        if (result.fitsLimit) {
          setError(null);
          setAirGapPendingFile({
            file: picked[0],
            originalBytes: result.originalBytes,
            compressedBytes: result.compressed.byteLength,
          });
          setAirGapPin(pinEnabled && /^\d{4,6}$/.test(pin) ? pin : '');
          return;
        }
        setAirGapNotice(t.airGapFallbackNote);
      } catch {
        setAirGapNotice(t.airGapFallbackNote);
      }
      uploadFiles(picked);
      return;
    }

    // Instant 1-tap upload when selecting a single file with an empty queue
    if (queuedFiles.length === 0 && picked.length === 1) {
      uploadFiles(picked);
      return;
    }

    setError(null);
    setQueuedFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}:${f.size}:${f.lastModified}`));
      const next = [...prev];
      for (const f of picked) {
        const key = `${f.name}:${f.size}:${f.lastModified}`;
        if (!seen.has(key)) {
          next.push(f);
          seen.add(key);
        }
      }
      if (next.length > MAX_BUNDLE_FILES) {
        setError(t.bundleMaxFilesError);
        return next.slice(0, MAX_BUNDLE_FILES);
      }
      return next;
    });
  };

  const handleRemoveQueued = (index: number) => {
    setQueuedFiles((prev) => prev.filter((_, idx) => idx !== index));
    if (error) setError(null);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    handleIncomingFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleIncomingFiles(e.dataTransfer.files);
  };

  const handleCopy = async (kind: 'code' | 'link' | 'key', value: string) => {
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

  // Zero-Server Animated QR Active Screen
  if (airGapPkg) {
    return (
      <AirGapSenderCard
        pkg={airGapPkg}
        t={t}
        lang={lang}
        onClose={() => {
          setAirGapPkg(null);
          setAirGapPendingFile(null);
          setAirGapPin('');
        }}
      />
    );
  }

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
                  {activeLocalDisplayName || activeTransfer.fileName}
                </h2>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                  <span>
                    {activeTransfer.encrypted
                      ? getShortFileExtension(activeLocalDisplayName || activeTransfer.fileName, activeTransfer.mimeType)
                      : ext}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatBytes(activeTransfer.size)}</span>
                  {activeTransfer.bundleCount && activeTransfer.bundleCount > 1 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {activeTransfer.bundleCount} {t.bundleFilesLabel}
                      </span>
                    </>
                  )}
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
                  {activeTransfer.encrypted && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#047857] dark:text-[#6EE7B7]">
                        <Shield className="h-3 w-3 shrink-0" />
                        <span>{t.e2eeBadge}</span>
                      </span>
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
                  {activeTransfer.blurProtected && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                        <EyeOff className="h-3 w-3 shrink-0" />
                        <span>{t.blurProtectBadge}</span>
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

          {/* Live Read Receipt Notification (opened & destroyed) */}
          {(readReceipt?.openedAt || activeTransfer.openedAt || activeTransfer.destroyedAt) && (
            <div
              role="status"
              className={`mt-4 flex items-start gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm ${
                readReceipt?.destroyedAt || activeTransfer.destroyedAt
                  ? 'border-[#FCA5A5]/70 dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 text-[#991B1B] dark:text-[#FCA5A5]'
                  : 'border-[#93C5FD]/70 dark:border-[#1E3A8A] bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 text-[#1E40AF] dark:text-[#93C5FD]'
              }`}
            >
              <BellRing className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1 font-medium leading-snug tabular-nums">
                {readReceipt?.destroyedAt || activeTransfer.destroyedAt ? (
                  lang === 'ur' ? (
                    <>
                      {t.readReceiptDestroyed}{' '}
                      <span dir="ltr" className="font-mono font-semibold">
                        ({formatShortTime(readReceipt?.openedAt || activeTransfer.openedAt || activeTransfer.destroyedAt!)} → {formatShortTime(readReceipt?.destroyedAt || activeTransfer.destroyedAt!)})
                      </span>
                    </>
                  ) : (
                    <>
                      {t.readReceiptOpened}{' '}
                      <span dir="ltr" className="font-mono font-semibold">
                        {formatShortTime(readReceipt?.openedAt || activeTransfer.openedAt || activeTransfer.destroyedAt!)}
                      </span>{' '}
                      {t.readReceiptDestroyed}
                    </>
                  )
                ) : (
                  <>
                    {t.readReceiptOpened}{' '}
                    <span dir="ltr" className="font-mono font-semibold">
                      {formatShortTime(readReceipt?.openedAt || activeTransfer.openedAt!)}
                    </span>
                    {readReceipt?.device ? ` · ${readReceipt.device}` : ''}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Live Recipient Download Progress Bar with ETA */}
          {liveProgress && !isDead && activeTransfer.status === 'downloading' && (
            <div className="mt-4 rounded-2xl border border-[#BFDBFE] dark:border-[#1E3A8A] bg-[#EFF6FF]/70 dark:bg-[#1E3A8A]/20 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#1E3A8A] dark:text-[#93C5FD] tabular-nums">
                <span>
                  {lang === 'ur'
                    ? `${t.recipientProgressLabel} ${liveProgress.percent}% — ${
                        liveProgress.etaSeconds > 0
                          ? `${formatEta(liveProgress.etaSeconds, lang)} ${t.remainingLabel}`
                          : t.calculatingEta
                      }`
                    : `${t.recipientProgressLabel} ${liveProgress.percent}% through — ${
                        liveProgress.etaSeconds > 0
                          ? `${formatEta(liveProgress.etaSeconds, lang)} ${t.remainingLabel}`
                          : t.calculatingEta
                      }`}
                </span>
                <span className="font-mono text-[11px] opacity-85">
                  {formatBytes(liveProgress.bytesReceived)} / {formatBytes(liveProgress.totalBytes)}
                  {liveProgress.speedBps > 0 ? ` · ${formatBytes(liveProgress.speedBps)}/s` : ''}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#DBEAFE] dark:bg-[#1E293B]">
                <div
                  className="h-full rounded-full bg-[#1D4ED8] dark:bg-[#60A5FA] transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.max(0, liveProgress.percent))}%` }}
                />
              </div>
            </div>
          )}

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
                {activeTransfer.encrypted && (
                  <p className="mt-3 flex items-start justify-center gap-1.5 rounded-xl bg-[#D1FAE5]/60 dark:bg-[#064E3B]/35 px-3 py-2 text-[11px] font-medium leading-snug text-[#065F46] dark:text-[#6EE7B7]">
                    <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{t.e2eeShareNote}</span>
                  </p>
                )}
                {activeTransfer.protected && (
                  <p className="mt-2 flex items-start justify-center gap-1.5 rounded-xl bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 px-3 py-2 text-[11px] font-medium leading-snug text-[#1E40AF] dark:text-[#93C5FD]">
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

                  {activeTransfer.encrypted && activeEncryptionKey && (
                    <button
                      type="button"
                      onClick={() => handleCopy('key', activeEncryptionKey)}
                      className="col-span-2 sm:col-span-3 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#6EE7B7]/60 dark:border-[#065F46] bg-[#ECFDF5] dark:bg-[#064E3B]/25 px-3 py-2 text-xs font-semibold text-[#065F46] dark:text-[#6EE7B7] transition-colors hover:bg-[#D1FAE5] dark:hover:bg-[#064E3B]/45"
                    >
                      {copiedKey === 'key' ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <KeyRound className="h-4 w-4" />
                      )}
                      <span className="whitespace-nowrap">
                        {copiedKey === 'key' ? t.copied : t.e2eeCopyKey}
                      </span>
                    </button>
                  )}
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

        {/* Bundled files preview on active transfer */}
        {activeTransfer.bundleFiles && activeTransfer.bundleFiles.length > 1 && (
          <div className="rounded-2xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] pb-2.5 border-b border-[#EEF0F4] dark:border-[#1E293B]">
              <FolderArchive className="h-4 w-4 text-[#1D4ED8] dark:text-[#60A5FA]" />
              <span>
                {t.bundleContentsTitle} ({activeTransfer.bundleFiles.length})
              </span>
            </div>
            <ul className="mt-2.5 max-h-48 overflow-y-auto divide-y divide-[#F1F5F9] dark:divide-[#1E293B]">
              {activeTransfer.bundleFiles.map((entry, idx) => (
                <li
                  key={`${entry}-${idx}`}
                  className="py-1.5 text-xs text-[#334155] dark:text-[#CBD5E1] truncate"
                >
                  {entry}
                </li>
              ))}
            </ul>
          </div>
        )}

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
          multiple
          className="hidden"
          onChange={handleFileChange}
        />
        <input
          ref={pdfInputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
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
          className={`mt-5 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-8 sm:py-10 text-center transition-colors ${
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
                  {encryptingPhase
                    ? t.e2eeEncrypting
                    : `${isBundlingUpload ? t.bundleZipping : t.uploadingLabel} ${uploadProgress}% · ${formatBytes(uploadedBytes)} / ${formatBytes(totalBytes)}`}
                </div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                <div
                  className="h-full rounded-full bg-[#1D4ED8] transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          ) : queuedFiles.length > 0 ? (
            <div className="w-full text-start space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E8F0] dark:border-[#1E293B]">
                <div className="flex items-center gap-2 min-w-0">
                  <FolderArchive className="h-5 w-5 shrink-0 text-[#1D4ED8] dark:text-[#60A5FA]" />
                  <h2 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                    {t.bundleTitle} · {queuedFiles.length}/{MAX_BUNDLE_FILES}
                  </h2>
                </div>
                <span className="text-xs font-medium text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                  {formatBytes(queuedFiles.reduce((acc, f) => acc + f.size, 0))} / {maxSizeMb} MB
                </span>
              </div>

              <ul className="max-h-56 overflow-y-auto divide-y divide-[#EEF0F4] dark:divide-[#1E293B] rounded-xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F]">
                {queuedFiles.map((f, idx) => (
                  <li
                    key={`${f.name}-${f.size}-${f.lastModified}-${idx}`}
                    className="flex items-center gap-3 px-3 py-2"
                  >
                    <FileTypeIcon mimeType={f.type} fileName={f.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                        {f.name}
                      </div>
                      <div className="text-[11px] text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
                        {formatBytes(f.size)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveQueued(idx)}
                      aria-label={`Remove ${f.name}`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#B91C1C] dark:hover:bg-[#7F1D1D]/25 dark:hover:text-[#FCA5A5]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>

              {queuedFiles.length > 1 && (
                <div>
                  <label
                    htmlFor="bundle-name-input"
                    className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] mb-1.5"
                  >
                    {t.bundleNameLabel}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="bundle-name-input"
                      type="text"
                      value={bundleName}
                      onChange={(e) => setBundleName(e.target.value.slice(0, 60))}
                      placeholder={t.bundleNamePlaceholder}
                      className="min-h-[42px] flex-1 min-w-0 rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#131926] px-3.5 text-sm text-[#0F172A] dark:text-[#F1F5F9] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
                    />
                    <span dir="ltr" className="text-xs font-mono font-semibold text-[#64748B] dark:text-[#94A3B8] shrink-0">
                      .zip
                    </span>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => uploadFiles(queuedFiles)}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] active:scale-[0.98]"
                >
                  <FolderArchive className="h-4 w-4 shrink-0" />
                  <span>
                    {queuedFiles.length > 1
                      ? t.bundleUploadBtn
                      : lang === 'ur' ? 'فائل اپلوڈ کریں' : 'Upload file'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={queuedFiles.length >= MAX_BUNDLE_FILES}
                  className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#131926] px-4 py-2.5 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] disabled:opacity-45"
                >
                  <Plus className="h-4 w-4" />
                  <span>{t.bundleAddMore}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQueuedFiles([]);
                    setBundleName('');
                    if (error) setError(null);
                  }}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] px-3.5 py-2.5 text-xs font-medium text-[#5B6678] dark:text-[#94A3B8] hover:bg-[#FEF2F2] hover:text-[#B91C1C] dark:hover:bg-[#7F1D1D]/25 dark:hover:text-[#FCA5A5]"
                >
                  {t.bundleClearAll}
                </button>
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
              <p className="mt-3 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                {lang === 'ur'
                  ? 'ایک سے زیادہ تصاویر یا پی ڈی ایف چنیں — خود بخود ایک ZIP بن جائے گا'
                  : 'Select multiple photos or PDFs to automatically bundle them as one ZIP'}
              </p>
            </>
          )}
        </div>

        {airGapPendingFile && (
          <div className="mt-4 rounded-2xl border border-[#A7F3D0] dark:border-[#065F46] bg-[#ECFDF5] dark:bg-[#064E3B]/25 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#065F46] dark:text-[#6EE7B7]">
                  <Radio className="h-3.5 w-3.5 shrink-0" />
                  <span>{t.airGapBadge}</span>
                </div>
                <div className="mt-0.5 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] truncate">
                  {airGapPendingFile.file.name}
                </div>
                <div className="text-[11px] text-[#047857] dark:text-[#A7F3D0]/85 tabular-nums">
                  {formatBytes(airGapPendingFile.originalBytes)} → {formatBytes(airGapPendingFile.compressedBytes)} compressed · 0 bytes to server
                </div>
              </div>
              <button
                type="button"
                aria-label="Cancel air-gap"
                onClick={() => {
                  setAirGapPendingFile(null);
                  setAirGapPin('');
                }}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#065F46] dark:text-[#6EE7B7] hover:bg-[#D1FAE5]/70"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-[#047857] dark:text-[#A7F3D0]/90">
              {t.airGapPinRequired}
            </p>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                dir="ltr"
                maxLength={6}
                value={airGapPin}
                onChange={(e) => {
                  setAirGapPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                  if (error) setError(null);
                }}
                placeholder={t.pinPlaceholder}
                className="min-h-[44px] flex-1 rounded-xl border border-[#6EE7B7] dark:border-[#065F46] bg-white dark:bg-[#131926] px-4 font-mono text-base font-semibold tracking-[0.2em] text-[#0F172A] dark:text-[#F1F5F9] placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:tracking-normal"
              />
              <button
                type="button"
                onClick={handleStartAirGap}
                disabled={airGapBuilding || airGapPin.length < 4}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
              >
                {airGapBuilding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radio className="h-4 w-4" />}
                <span>{t.airGapStartBtn}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const f = airGapPendingFile.file;
                setAirGapPendingFile(null);
                setAirGapPin('');
                uploadFiles([f]);
              }}
              className="text-[11px] font-semibold text-[#1D4ED8] dark:text-[#60A5FA] hover:underline"
            >
              {lang === 'ur' ? 'اس کے بجائے سرور پر اپلوڈ کریں' : 'Upload to server instead'}
            </button>
          </div>
        )}

        {airGapNotice && (
          <div className="mt-4 rounded-xl border border-[#FCD34D]/60 dark:border-[#78350F] bg-[#FEF3C7]/70 dark:bg-[#78350F]/25 px-4 py-2.5 text-xs font-medium text-[#92400E] dark:text-[#FCD34D]">
            {airGapNotice}
          </div>
        )}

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
          {/* Link Expiry Selector: 1 download, 10 min, 1 hour, 24 hours */}
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
                <span>{t.expiryLabel}</span>
              </span>
              {expiryMode === 'one-time' && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B45309] dark:text-[#FCD34D]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>{t.oneTimeBadge}</span>
                </span>
              )}
            </div>
            <div
              role="radiogroup"
              aria-label={t.expiryLabel}
              className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-xl bg-[#F1F5F9] dark:bg-[#0F1521] p-1"
            >
              {(
                [
                  { value: 'one-time', label: t.expiryOneDownload },
                  { value: 10, label: t.expiry10m },
                  { value: 60, label: t.expiry1h },
                  { value: 1440, label: t.expiry24h },
                ] as const
              ).map((opt) => {
                const selected = expiryMode === opt.value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setExpiryMode(opt.value)}
                    className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors tabular-nums whitespace-nowrap ${
                      selected
                        ? 'bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] shadow-sm'
                        : 'text-[#5B6678] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                    }`}
                  >
                    {opt.value === 'one-time' && (
                      <ShieldCheck
                        className={`h-3.5 w-3.5 shrink-0 ${
                          selected
                            ? 'text-[#B45309] dark:text-[#FCD34D]'
                            : 'text-[#64748B] dark:text-[#94A3B8]'
                        }`}
                      />
                    )}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
            {expiryMode === 'one-time' && (
              <p className="mt-2 text-[11px] leading-snug text-[#92400E] dark:text-[#FCD34D]">
                {t.expiryOneDownloadNote}
              </p>
            )}
          </div>

          {/* End-to-end encryption (E2EE) switch */}
          {e2eeSupported && (
            <button
              type="button"
              role="switch"
              aria-checked={e2eeEnabled}
              onClick={() => setE2eeEnabled((prev) => !prev)}
              className="sm:col-span-2 flex min-h-[44px] items-start justify-between gap-3 rounded-xl bg-[#ECFDF5] dark:bg-[#064E3B]/25 border border-[#A7F3D0]/70 dark:border-[#065F46] px-3.5 py-2.5 text-start transition-colors hover:bg-[#D1FAE5]/70 dark:hover:bg-[#064E3B]/35"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#065F46] dark:text-[#6EE7B7]">
                  <Shield className="h-3.5 w-3.5 shrink-0" />
                  <span>{t.e2eeLabel}</span>
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-[#047857]/85 dark:text-[#A7F3D0]/80">
                  {t.e2eeDesc}
                </div>
              </div>
              <span
                dir="ltr"
                className={`mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  e2eeEnabled ? 'bg-[#059669]' : 'bg-[#CBD5E1] dark:bg-[#334155]'
                }`}
              >
                <span
                  className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                    e2eeEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>
          )}

          {/* Zero-Server Animated QR toggle (Air-Gap mode) */}
          {airGapSupported && (
            <button
              type="button"
              role="switch"
              aria-checked={airGapEnabled}
              onClick={() => {
                setAirGapEnabled((prev) => !prev);
                setAirGapNotice(null);
                setAirGapPendingFile(null);
              }}
              className="sm:col-span-2 flex min-h-[44px] items-start justify-between gap-3 rounded-xl bg-[#F8FAFC] dark:bg-[#0F1521] border border-[#E4E7EC] dark:border-[#232D3F] px-3.5 py-2.5 text-start transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[#1A2233]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  <Radio className="h-3.5 w-3.5 shrink-0 text-[#059669] dark:text-[#6EE7B7]" />
                  <span>{t.airGapLabel}</span>
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-[#5B6678] dark:text-[#94A3B8]">
                  {t.airGapDesc}
                </div>
              </div>
              <span
                dir="ltr"
                className={`mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  airGapEnabled ? 'bg-[#059669]' : 'bg-[#CBD5E1] dark:bg-[#334155]'
                }`}
              >
                <span
                  className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                    airGapEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>
          )}

          {/* Screenshot-blocking blur shield option */}
          <button
            type="button"
            role="switch"
            aria-checked={blurProtected}
            onClick={() => setBlurProtected((prev) => !prev)}
            className="sm:col-span-2 flex min-h-[44px] items-start justify-between gap-3 rounded-xl bg-[#F8FAFC] dark:bg-[#0F1521] border border-[#E4E7EC] dark:border-[#232D3F] px-3.5 py-2.5 text-start transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[#1A2233]"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                <EyeOff className="h-3.5 w-3.5 shrink-0 text-[#7C3AED] dark:text-[#C4B5FD]" />
                <span>{t.blurProtectLabel}</span>
              </div>
              <div className="mt-0.5 text-[11px] leading-snug text-[#5B6678] dark:text-[#94A3B8]">
                {t.blurProtectDesc}
              </div>
            </div>
            <span
              dir="ltr"
              className={`mt-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                blurProtected ? 'bg-[#7C3AED]' : 'bg-[#CBD5E1] dark:bg-[#334155]'
              }`}
            >
              <span
                className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                  blurProtected ? 'translate-x-5' : 'translate-x-0'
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
