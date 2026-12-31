import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  Check,
  Clock,
  Download,
  Eye,
  EyeOff,
  Flashlight,
  FolderArchive,
  ImagePlus,
  KeyRound,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  Shield,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import type { Copy } from '../lib/i18n.ts';
import {
  extractTransferCode,
  formatBytes,
  formatCodeDisplay,
  formatCountdown,
  getDeviceLabel,
  getShortFileExtension,
} from '../lib/format.ts';
import { decryptFilePayload, extractKeyFromInput, isValidKeyFormat } from '../lib/e2ee.ts';
import type { E2EEMetadata } from '../lib/e2ee.ts';
import { useTransferSocket } from '../hooks/useTransferSocket.ts';
import { FileTypeIcon } from './FileTypeIcon.tsx';
import { MatrixTransferLoader } from './MatrixLoader.tsx';
import type { HistoryItem, TransferInfo } from '../types.ts';

interface Props {
  t: Copy;
  initialCode: string | null;
  initialKey?: string | null;
  onConsumeInitialCode: () => void;
  onRecordHistory: (item: HistoryItem) => void;
}

export function ScanView({ t, initialCode, initialKey, onConsumeInitialCode, onRecordHistory }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanLoopRef = useRef<number | null>(null);
  const qrImageInputRef = useRef<HTMLInputElement>(null);
  const lastScanRef = useRef<number>(0);

  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [codeInput, setCodeInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [incoming, setIncoming] = useState<TransferInfo | null>(null);
  const [encryptionKey, setEncryptionKey] = useState<string | null>(null);
  const [manualKeyInput, setManualKeyInput] = useState('');
  const [manualKeyError, setManualKeyError] = useState<string | null>(null);
  const [decrypting, setDecrypting] = useState(false);
  const [decryptedMeta, setDecryptedMeta] = useState<E2EEMetadata | null>(null);
  const [decryptedBlobUrl, setDecryptedBlobUrl] = useState<string | null>(null);
  const [unlockToken, setUnlockToken] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [unlockLoading, setUnlockLoading] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [pinCooldownSeconds, setPinCooldownSeconds] = useState(0);
  const [pinLockedForever, setPinLockedForever] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [downloadDone, setDownloadDone] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  // Clean up local decrypted object URLs to avoid retaining sensitive blobs in memory
  useEffect(() => {
    return () => {
      if (decryptedBlobUrl) {
        URL.revokeObjectURL(decryptedBlobUrl);
      }
    };
  }, [decryptedBlobUrl]);

  // Live WebSocket updates for incoming transfer (so receiver sees if sender deletes or expires it)
  useTransferSocket({
    code: incoming?.code ?? null,
    onUpdate: (updated) => {
      setIncoming(updated);
    },
  });

  useEffect(() => {
    if (!incoming) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [incoming]);

  useEffect(() => {
    if (pinCooldownSeconds <= 0) return;
    const id = setTimeout(() => {
      setPinCooldownSeconds((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearTimeout(id);
  }, [pinCooldownSeconds]);

  const stopCamera = useCallback(() => {
    if (scanLoopRef.current !== null) {
      cancelAnimationFrame(scanLoopRef.current);
      scanLoopRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const lookupTransfer = useCallback(
    async (rawCodeOrUrl: string, notifyScan: boolean, explicitKey?: string | null) => {
      const code = extractTransferCode(rawCodeOrUrl);
      if (!code) {
        setLookupError(t.invalidCode);
        return;
      }

      const extractedKey = explicitKey || extractKeyFromInput(rawCodeOrUrl);

      stopCamera();
      setLookupLoading(true);
      setLookupError(null);
      setDownloadDone(false);
      setDownloadError(null);
      setShowPreview(false);
      setUnlockToken(null);
      setPinInput('');
      setUnlockError(null);
      setPinCooldownSeconds(0);
      setPinLockedForever(false);
      setManualKeyInput('');
      setManualKeyError(null);
      setDecryptedMeta(null);
      setDecryptedBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setEncryptionKey(extractedKey && isValidKeyFormat(extractedKey) ? extractedKey : null);

      try {
        const params = new URLSearchParams();
        if (notifyScan) {
          params.set('notify', '1');
          params.set('device', getDeviceLabel());
        }
        const query = params.toString() ? `?${params.toString()}` : '';
        const res = await fetch(`/api/transfers/${encodeURIComponent(code)}${query}`);
        if (res.status === 404) {
          setLookupError(t.codeNotFound);
          return;
        }
        if (!res.ok) {
          setLookupError(t.codeNotFound);
          return;
        }
        const data = (await res.json()) as { transfer: TransferInfo };
        setIncoming(data.transfer);
        setCodeInput('');
        if (typeof navigator.vibrate === 'function') {
          navigator.vibrate(60);
        }
      } catch {
        setLookupError(t.codeNotFound);
      } finally {
        setLookupLoading(false);
      }
    },
    [stopCamera, t.codeNotFound, t.invalidCode],
  );

  // Auto-open transfer if user arrived via scanning a QR link (?receive=CODE#k=KEY)
  useEffect(() => {
    if (initialCode) {
      lookupTransfer(initialCode, true, initialKey ?? null);
      onConsumeInitialCode();
    }
  }, [initialCode, initialKey, lookupTransfer, onConsumeInitialCode]);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user' = facingMode) => {
      setCameraError(null);
      setLookupError(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(t.cameraUnavailable);
        return;
      }

      stopCamera();

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        streamRef.current = stream;

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
          setTorchSupported(Boolean(caps.torch));
        }

        const video = videoRef.current;
        if (!video) {
          stopCamera();
          return;
        }
        video.srcObject = stream;
        await video.play();
        setCameraActive(true);

        const tick = (ts: number) => {
          const vid = videoRef.current;
          const canvas = canvasRef.current;
          if (!vid || !canvas || !streamRef.current) return;

          // Decode at ~10 fps to save mobile battery
          if (ts - lastScanRef.current >= 100 && vid.readyState >= vid.HAVE_CURRENT_DATA) {
            lastScanRef.current = ts;
            const vw = vid.videoWidth;
            const vh = vid.videoHeight;
            if (vw > 0 && vh > 0) {
              const targetW = Math.min(640, vw);
              const targetH = Math.round((vh / vw) * targetW);
              canvas.width = targetW;
              canvas.height = targetH;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(vid, 0, 0, targetW, targetH);
                const imgData = ctx.getImageData(0, 0, targetW, targetH);
                const decoded = jsQR(imgData.data, targetW, targetH, {
                  inversionAttempts: 'attemptBoth',
                });
                if (decoded && decoded.data) {
                  const found = extractTransferCode(decoded.data);
                  if (found) {
                    lookupTransfer(decoded.data, true);
                    return;
                  }
                }
              }
            }
          }

          scanLoopRef.current = requestAnimationFrame(tick);
        };

        scanLoopRef.current = requestAnimationFrame(tick);
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(t.cameraPermissionDenied);
        } else {
          setCameraError(t.cameraUnavailable);
        }
        stopCamera();
      }
    },
    [facingMode, lookupTransfer, stopCamera, t.cameraPermissionDenied, t.cameraUnavailable],
  );

  const toggleSwitchCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (cameraActive) {
      startCamera(next);
    }
  };

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // Device rejected torch constraint
    }
  };

  const handleQrImagePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCameraError(null);
    setLookupError(null);

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 1200;
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w > maxSide || h > maxSide) {
          const ratio = maxSide / Math.max(w, h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setLookupError(t.qrImageNotFound);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const decoded = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
        if (decoded && decoded.data) {
          const found = extractTransferCode(decoded.data);
          if (found) {
            lookupTransfer(decoded.data, true);
            return;
          }
        }
        setLookupError(t.qrImageNotFound);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setLookupError(t.qrImageNotFound);
    };
    img.src = url;
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    lookupTransfer(codeInput, true);
  };

  const handleUnlockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!incoming || unlockLoading || pinLockedForever || pinCooldownSeconds > 0) return;

    const cleanPin = pinInput.trim();
    if (!/^\d{4,6}$/.test(cleanPin)) {
      setUnlockError(t.pinInvalid);
      return;
    }

    setUnlockLoading(true);
    setUnlockError(null);
    try {
      const res = await fetch(`/api/transfers/${encodeURIComponent(incoming.code)}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: cleanPin, device: getDeviceLabel() }),
      });

      const data = (await res.json()) as {
        unlocked?: boolean;
        unlockToken?: string | null;
        error?: string;
        remainingAttempts?: number;
        retryAfterSeconds?: number;
      };

      if (res.ok && data.unlocked) {
        setUnlockToken(data.unlockToken ?? 'unlocked');
        setPinInput('');
        setUnlockError(null);
        if (typeof navigator.vibrate === 'function') {
          navigator.vibrate([40, 30, 50]);
        }
        return;
      }

      if (res.status === 423 || data.error === 'PIN_LOCKED') {
        setPinLockedForever(true);
        setUnlockError(t.pinPermanentlyLocked);
        return;
      }

      if (res.status === 429 || data.error === 'PIN_COOLDOWN') {
        const secs = Math.max(1, data.retryAfterSeconds ?? 60);
        setPinCooldownSeconds(secs);
        setUnlockError(null);
        return;
      }

      if (res.status === 410) {
        setUnlockError(t.fileDeletedDesc);
        return;
      }

      if (res.status === 401 && typeof data.remainingAttempts === 'number') {
        setUnlockError(`${t.pinWrong} (${data.remainingAttempts} ${t.pinAttemptsLeft})`);
        return;
      }

      setUnlockError(data.error === 'INVALID_PIN_FORMAT' ? t.pinInvalid : t.pinWrong);
    } catch {
      setUnlockError(t.pinWrong);
    } finally {
      setUnlockLoading(false);
    }
  };

  const handleManualKeySubmit = (e: FormEvent) => {
    e.preventDefault();
    const extracted = extractKeyFromInput(manualKeyInput);
    if (!extracted) {
      setManualKeyError(t.e2eeKeyInvalid);
      return;
    }
    setEncryptionKey(extracted);
    setManualKeyInput('');
    setManualKeyError(null);
    setDownloadError(null);
  };

  const handleDownload = async () => {
    if (!incoming || downloading || decrypting) return;

    if (incoming.encrypted && !encryptionKey) {
      setManualKeyError(t.e2eeKeyRequiredDesc);
      return;
    }

    setDownloading(true);
    setDownloadError(null);
    setDownloadProgress(0);
    setDownloadedBytes(0);

    const device = encodeURIComponent(getDeviceLabel());
    const downloadUrl = `/api/transfers/${encodeURIComponent(incoming.code)}/download?device=${device}`;

    try {
      const res = await fetch(downloadUrl, {
        headers: unlockToken ? { 'X-Unlock-Token': unlockToken } : undefined,
      });
      if (res.status === 401) {
        setUnlockToken(null);
        setShowPreview(false);
        setUnlockError(t.pinRequiredDesc);
        return;
      }
      if (res.status === 410) {
        setDownloadError(t.fileDeletedDesc);
        return;
      }
      if (!res.ok) {
        setDownloadError(t.codeNotFound);
        return;
      }

      const contentLength = Number(res.headers.get('Content-Length')) || incoming.size;
      let rawBytes: Uint8Array;

      if (res.body) {
        const reader = res.body.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            setDownloadedBytes(received);
            if (contentLength > 0) {
              setDownloadProgress(Math.min(100, Math.round((received / contentLength) * 100)));
            }
          }
        }
        rawBytes = new Uint8Array(received);
        let offset = 0;
        for (const chunk of chunks) {
          rawBytes.set(chunk, offset);
          offset += chunk.byteLength;
        }
      } else {
        const buf = await res.arrayBuffer();
        rawBytes = new Uint8Array(buf);
        setDownloadProgress(100);
        setDownloadedBytes(rawBytes.byteLength);
      }

      let finalBlob: Blob;
      let finalFileName = incoming.fileName;
      let finalMime = incoming.mimeType || 'application/octet-stream';

      if (incoming.encrypted && encryptionKey) {
        setDecrypting(true);
        try {
          const decrypted = await decryptFilePayload(rawBytes, encryptionKey);
          finalBlob = decrypted.blob;
          finalFileName = decrypted.meta.name;
          finalMime = decrypted.meta.mimeType;
          setDecryptedMeta(decrypted.meta);
        } catch {
          setDownloadError(t.e2eeDecryptFailed);
          return;
        } finally {
          setDecrypting(false);
        }
      } else {
        finalBlob = new Blob([rawBytes as BlobPart], { type: finalMime });
      }

      const blobUrl = URL.createObjectURL(finalBlob);
      if (incoming.encrypted) {
        setDecryptedBlobUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return blobUrl;
        });
      }

      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = finalFileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (!incoming.encrypted) {
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      }

      setDownloadDone(true);
      if (typeof navigator.vibrate === 'function') {
        navigator.vibrate([50, 40, 80]);
      }

      onRecordHistory({
        id: `recv-${incoming.code}-${Date.now()}`,
        direction: 'received',
        code: incoming.code,
        fileName: finalFileName,
        mimeType: finalMime,
        size: finalBlob.size,
        timestamp: Date.now(),
        peerDevice: incoming.senderDevice,
        status: 'completed',
      });
    } catch {
      setDownloadError(t.codeNotFound);
    } finally {
      setDownloading(false);
      setDecrypting(false);
    }
  };

  // Incoming File Receive Screen
  if (incoming) {
    const isDead =
      incoming.status === 'expired' ||
      incoming.status === 'deleted' ||
      now >= incoming.expiresAt;
    const effectiveName = decryptedMeta?.name || (incoming.encrypted ? t.e2eeServerBlindLabel : incoming.fileName);
    const effectiveMime = decryptedMeta?.mimeType || incoming.mimeType;
    const effectiveBundleFiles = decryptedMeta?.bundleFiles || incoming.bundleFiles;
    const effectiveBundleCount = decryptedMeta?.bundleCount || incoming.bundleCount;
    const isPdf = effectiveMime === 'application/pdf';
    const isImage =
      effectiveMime.startsWith('image/') &&
      (incoming.encrypted ? Boolean(decryptedBlobUrl) : incoming.previewable);
    const canPreview = incoming.encrypted
      ? Boolean(decryptedBlobUrl && (isPdf || effectiveMime.startsWith('image/')))
      : incoming.previewable;
    const isPinLocked = incoming.protected && !unlockToken && !isDead;
    const isKeyMissing = Boolean(incoming.encrypted && !encryptionKey && !isDead);
    const ext = incoming.encrypted && !decryptedMeta
      ? 'E2EE'
      : getShortFileExtension(effectiveName, effectiveMime);
    const previewUrl = incoming.encrypted
      ? decryptedBlobUrl || ''
      : `/api/transfers/${encodeURIComponent(incoming.code)}/preview${
          unlockToken && incoming.protected ? `?unlockToken=${encodeURIComponent(unlockToken)}` : ''
        }`;

    return (
      <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-7">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#EEF0F4] dark:border-[#1E293B]">
          <div>
            <div className="text-xs font-medium text-[#5B6678] dark:text-[#94A3B8]">
              {t.incomingTitle} · <span dir="ltr" className="font-mono tabular-nums">{formatCodeDisplay(incoming.code)}</span>
            </div>
            <h2 className="mt-1 text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#F1F5F9] break-words">
              {effectiveName}
            </h2>
          </div>
          <FileTypeIcon mimeType={effectiveMime} fileName={effectiveName} size="lg" />
        </div>

        {/* Quiet unboxed metadata */}
        <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[#5B6678] dark:text-[#94A3B8] tabular-nums">
          <span>{ext}</span>
          <span aria-hidden="true">·</span>
          <span>{formatBytes(incoming.size)}</span>
          {effectiveBundleCount && effectiveBundleCount > 1 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {effectiveBundleCount} {t.bundleFilesLabel}
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>
            {t.fromDevice}: {incoming.senderDevice}
          </span>
          {!isDead && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {formatCountdown(incoming.expiresAt, now)}
              </span>
            </>
          )}
          {incoming.encrypted && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-semibold text-[#047857] dark:text-[#6EE7B7]">
                <Shield className="h-3.5 w-3.5" />
                <span>{t.e2eeBadge}</span>
              </span>
            </>
          )}
          {incoming.protected && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                {unlockToken ? (
                  <Unlock className="h-3.5 w-3.5 text-[#047857] dark:text-[#6EE7B7]" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                <span>{t.pinBadge}</span>
              </span>
            </>
          )}
        </div>

        {effectiveBundleFiles && effectiveBundleFiles.length > 1 && (
          <div className="mt-4 rounded-2xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#0F1521] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] pb-2 border-b border-[#E2E8F0] dark:border-[#1E293B]">
              <FolderArchive className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-[#60A5FA]" />
              <span>
                {t.bundleContentsTitle} ({effectiveBundleFiles.length})
              </span>
            </div>
            <ul className="mt-2 max-h-40 overflow-y-auto divide-y divide-[#EEF0F4] dark:divide-[#1E293B]">
              {effectiveBundleFiles.map((entry, idx) => (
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

        {/* Missing Decryption Key Gate (when opened via 6-char code without #k= fragment) */}
        {isKeyMissing && (
          <form
            onSubmit={handleManualKeySubmit}
            className="mt-5 rounded-2xl border border-[#A7F3D0] dark:border-[#065F46] bg-[#ECFDF5] dark:bg-[#064E3B]/25 p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#059669]/15 text-[#047857] dark:text-[#6EE7B7]">
                <KeyRound className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#064E3B] dark:text-[#6EE7B7]">
                  {t.e2eeKeyRequiredTitle}
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[#047857] dark:text-[#A7F3D0]/85">
                  {t.e2eeKeyRequiredDesc}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                dir="ltr"
                value={manualKeyInput}
                onChange={(e) => {
                  setManualKeyInput(e.target.value);
                  if (manualKeyError) setManualKeyError(null);
                }}
                placeholder={t.e2eeKeyPlaceholder}
                autoComplete="off"
                className="min-h-[46px] flex-1 rounded-xl border border-[#6EE7B7] dark:border-[#065F46] bg-white dark:bg-[#131926] px-3.5 font-mono text-xs text-[#0F172A] dark:text-[#F1F5F9] focus:border-[#059669] focus:outline-none focus:ring-2 focus:ring-[#059669]/20"
              />
              <button
                type="submit"
                disabled={!manualKeyInput.trim()}
                className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#059669] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
              >
                <KeyRound className="h-4 w-4" />
                <span>{t.e2eeDecryptBtn}</span>
              </button>
            </div>

            {manualKeyError && (
              <p role="alert" className="text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5]">
                {manualKeyError}
              </p>
            )}
          </form>
        )}

        {incoming.oneTime && !isDead && !downloadDone && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-[#FEF3C7]/70 dark:bg-[#78350F]/25 px-3.5 py-2.5 text-xs text-[#92400E] dark:text-[#FCD34D]">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{t.oneTimeWarning}</span>
          </div>
        )}

        {/* PIN Unlock Gate */}
        {isPinLocked && (
          <form
            onSubmit={handleUnlockSubmit}
            className="mt-5 rounded-2xl border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F1521] p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] dark:bg-[#3B82F6]/20 dark:text-[#93C5FD]">
                <Lock className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                  {t.pinRequiredTitle}
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[#5B6678] dark:text-[#94A3B8]">
                  {t.pinRequiredDesc}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <input
                  id="unlock-pin-input"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  dir="ltr"
                  maxLength={6}
                  autoFocus
                  autoComplete="one-time-code"
                  disabled={pinLockedForever || unlockLoading}
                  value={pinInput}
                  onChange={(e) => {
                    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                    setPinInput(digitsOnly);
                    if (unlockError) setUnlockError(null);
                  }}
                  placeholder={t.pinPlaceholder}
                  className="min-h-[48px] w-full rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#131926] pl-4 pr-11 font-mono text-lg font-semibold tracking-[0.24em] text-[#0F172A] dark:text-[#F1F5F9] placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:tracking-normal placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((p) => !p)}
                  aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <button
                type="submit"
                disabled={
                  unlockLoading ||
                  pinLockedForever ||
                  pinCooldownSeconds > 0 ||
                  pinInput.length < 4
                }
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
              >
                {unlockLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Unlock className="h-4 w-4" />
                )}
                <span>{unlockLoading ? t.pinUnlocking : t.pinUnlockBtn}</span>
              </button>
            </div>

            {pinCooldownSeconds > 0 && (
              <div
                role="alert"
                className="rounded-xl bg-[#FEF3C7]/80 dark:bg-[#78350F]/30 px-3 py-2 text-xs font-medium text-[#92400E] dark:text-[#FCD34D] tabular-nums"
              >
                {t.pinCooldown} {pinCooldownSeconds}s
              </div>
            )}

            {unlockError && pinCooldownSeconds === 0 && (
              <div
                role="alert"
                className="rounded-xl border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 px-3 py-2 text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5]"
              >
                {unlockError}
              </div>
            )}
          </form>
        )}

        {incoming.protected && unlockToken && !isDead && !downloadDone && (
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#D1FAE5]/60 dark:bg-[#064E3B]/35 px-3.5 py-2 text-xs font-semibold text-[#065F46] dark:text-[#6EE7B7]">
            <Unlock className="h-4 w-4 shrink-0" />
            <span>{t.pinUnlockedMsg}</span>
          </div>
        )}

        {/* Inline safe preview for PDF & Images */}
        {!isDead && !isPinLocked && canPreview && showPreview && previewUrl && (
          <div className="mt-5 overflow-hidden rounded-2xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#0B0F17]">
            {isImage ? (
              <img
                src={previewUrl}
                alt={effectiveName}
                className="mx-auto max-h-80 w-auto object-contain"
              />
            ) : isPdf ? (
              <iframe
                src={previewUrl}
                title={effectiveName}
                className="h-80 w-full border-0 bg-white"
              />
            ) : null}
          </div>
        )}

        {/* Matrix download progress */}
        {(downloading || decrypting) && (
          <div className="mt-5 flex flex-col sm:flex-row items-center gap-5 rounded-2xl bg-[#F8FAFC] dark:bg-[#0B0F17] p-4 border border-[#EEF0F4] dark:border-[#1E293B]">
            <MatrixTransferLoader progress={downloadProgress} complete={false} size="sm" />
            <div className="w-full flex-1 space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular-nums">
                <span>{decrypting ? t.e2eeDecrypting : t.downloadingFile}</span>
                <span>
                  {downloadProgress}% · {formatBytes(downloadedBytes)} / {formatBytes(incoming.size)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                <div
                  className="h-full rounded-full bg-[#1D4ED8] transition-all duration-150"
                  style={{ width: `${downloadProgress}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {downloadDone && (
          <div className="mt-5 flex items-center gap-4 rounded-2xl bg-[#D1FAE5]/70 dark:bg-[#064E3B]/40 px-4 py-3.5 text-sm font-semibold text-[#065F46] dark:text-[#6EE7B7]">
            <MatrixTransferLoader progress={100} complete size="sm" tone="auto" />
            <span>{incoming.encrypted ? t.e2eeDecryptedSuccess : t.savedSuccess}</span>
          </div>
        )}

        {(isDead || downloadError) && !downloadDone && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 px-4 py-3 text-sm text-[#991B1B] dark:text-[#FCA5A5]"
          >
            {downloadError || (incoming.status === 'deleted' ? t.fileDeletedDesc : t.fileExpiredDesc)}
          </div>
        )}

        {/* Action buttons */}
        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          {!isDead && !isPinLocked && !isKeyMissing && (
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading || decrypting}
              className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] active:scale-[0.98] disabled:opacity-60"
            >
              {downloading || decrypting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Download className="h-5 w-5" />
              )}
              <span>
                {downloadDone
                  ? t.downloadAgain
                  : incoming.encrypted
                    ? t.e2eeDecryptBtn
                    : t.downloadFile}
              </span>
            </button>
          )}

          {!isDead && !isPinLocked && canPreview && (
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#1A2233] px-5 py-3 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] transition-colors hover:bg-[#EEF2F6] dark:hover:bg-[#232D3F]"
            >
              {showPreview ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              <span>{showPreview ? t.hidePreview : t.previewFile}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setIncoming(null);
              setEncryptionKey(null);
              setManualKeyInput('');
              setManualKeyError(null);
              setDecryptedMeta(null);
              setDecryptedBlobUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return null;
              });
              setUnlockToken(null);
              setPinInput('');
              setUnlockError(null);
              setPinCooldownSeconds(0);
              setPinLockedForever(false);
              setDownloadDone(false);
              setDownloadError(null);
              setShowPreview(false);
            }}
            className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] px-5 py-3 text-sm font-semibold text-[#334155] dark:text-[#CBD5E1] transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
          >
            <QrCode className="h-4 w-4" />
            <span>{t.scanAnother}</span>
          </button>
        </div>
      </div>
    );
  }

  // Camera Scanner + Manual Code screen
  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-7">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
          {t.scanHeading}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[#5B6678] dark:text-[#94A3B8]">
          {t.scanSubheading}
        </p>

        {/* Hidden canvas & gallery QR input */}
        <canvas ref={canvasRef} className="hidden" />
        <input
          ref={qrImageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleQrImagePick}
        />

        {/* Camera viewfinder container */}
        <div className="relative mt-5 aspect-[4/3] sm:aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[#0F172A]">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
          />

          {cameraActive ? (
            <>
              {/* Target alignment corners */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
                <div className="relative h-56 w-56 rounded-2xl">
                  <span className="absolute left-0 top-0 h-8 w-8 rounded-tl-xl border-l-4 border-t-4 border-white" />
                  <span className="absolute right-0 top-0 h-8 w-8 rounded-tr-xl border-r-4 border-t-4 border-white" />
                  <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-xl border-b-4 border-l-4 border-white" />
                  <span className="absolute bottom-0 right-0 h-8 w-8 rounded-br-xl border-b-4 border-r-4 border-white" />
                  <span className="animate-scanline absolute left-3 right-3 top-2 h-0.5 rounded-full bg-[#60A5FA]" />
                </div>
              </div>
              <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-black/65 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
                {t.scanningHint}
              </div>
            </>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center text-white">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10">
                <Camera className="h-7 w-7 text-white" />
              </div>
              <p className="mt-4 max-w-xs text-sm text-[#CBD5E1]">
                {cameraError || t.scanningHint}
              </p>
              <button
                type="button"
                onClick={() => startCamera(facingMode)}
                className="mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] active:scale-[0.98]"
              >
                <Camera className="h-4 w-4" />
                <span>{t.startCamera}</span>
              </button>
            </div>
          )}
        </div>

        {/* Camera toolbar */}
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          {cameraActive && (
            <>
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#1A2233] px-4 py-2 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#EEF2F6] dark:hover:bg-[#232D3F]"
              >
                <CameraOff className="h-4 w-4" />
                <span>{t.stopCamera}</span>
              </button>
              <button
                type="button"
                onClick={toggleSwitchCamera}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#1A2233] px-4 py-2 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-[#EEF2F6] dark:hover:bg-[#232D3F]"
              >
                <RefreshCw className="h-4 w-4" />
                <span>{t.switchCamera}</span>
              </button>
              {torchSupported && (
                <button
                  type="button"
                  onClick={toggleTorch}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
                    torchOn
                      ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                      : 'border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#1A2233] text-[#0F172A] dark:text-[#F1F5F9]'
                  }`}
                >
                  <Flashlight className="h-4 w-4" />
                  <span>{t.torchToggle}</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => qrImageInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#1A2233] px-4 py-2 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] transition-colors hover:bg-[#EEF2F6] dark:hover:bg-[#232D3F]"
          >
            <ImagePlus className="h-4 w-4" />
            <span>{t.uploadQrImage}</span>
          </button>
        </div>

        {/* Manual code entry */}
        <div className="mt-6 pt-5 border-t border-[#EEF0F4] dark:border-[#1E293B]">
          <label
            htmlFor="manual-code-input"
            className="block text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]"
          >
            {t.orEnterCode}
          </label>
          <form onSubmit={handleManualSubmit} className="mt-2.5 flex flex-col sm:flex-row gap-2.5">
            <input
              id="manual-code-input"
              type="text"
              dir="ltr"
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value.toUpperCase().slice(0, 12));
                if (lookupError) setLookupError(null);
              }}
              placeholder={t.codePlaceholder}
              autoComplete="off"
              autoCapitalize="characters"
              className="min-h-[48px] flex-1 rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F1521] px-4 font-mono text-base font-semibold tracking-[0.14em] text-[#0F172A] dark:text-[#F1F5F9] placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-[#94A3B8] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
            />
            <button
              type="submit"
              disabled={lookupLoading || !codeInput.trim()}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#0F172A] dark:bg-[#F1F5F9] px-6 py-3 text-sm font-semibold text-white dark:text-[#0F172A] transition-colors hover:bg-[#1E293B] dark:hover:bg-white disabled:opacity-50 whitespace-nowrap"
            >
              {lookupLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              <span>{lookupLoading ? t.lookingUp : t.openFile}</span>
            </button>
          </form>

          {lookupError && (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-[#FCA5A5] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#7F1D1D]/25 px-4 py-2.5 text-sm text-[#991B1B] dark:text-[#FCA5A5]"
            >
              {lookupError}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
