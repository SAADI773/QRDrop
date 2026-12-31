import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { motion } from 'framer-motion';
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
  Pause,
  Play,
  QrCode,
  Radio,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import type { Copy } from '../lib/i18n.ts';
import {
  extractTransferCode,
  formatBytes,
  formatCodeDisplay,
  formatCountdown,
  formatEta,
  getDeviceLabel,
  getShortFileExtension,
} from '../lib/format.ts';
import { decryptFilePayload, extractKeyFromInput, isValidKeyFormat } from '../lib/e2ee.ts';
import type { E2EEMetadata } from '../lib/e2ee.ts';
import { parseAirGapFrame, reassembleAndDecryptAirGap } from '../lib/airgap.ts';
import type { AirGapMeta } from '../lib/airgap.ts';
import {
  assembleChunks,
  clearResumeState,
  loadResumeState,
  saveResumeRecord,
} from '../lib/resumeStore.ts';
import type { ResumeDownloadRecord } from '../lib/resumeStore.ts';
import { useTransferSocket } from '../hooks/useTransferSocket.ts';
import { FileTypeIcon } from './FileTypeIcon.tsx';
import { MatrixTransferLoader } from './MatrixLoader.tsx';
import { TransferSkeleton } from './TransferSkeleton.tsx';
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
  const viewfinderRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanLoopRef = useRef<number | null>(null);
  const snapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const qrImageInputRef = useRef<HTMLInputElement>(null);
  const lastScanRef = useRef<number>(0);

  const [detectedSnap, setDetectedSnap] = useState<{
    leftPct: number;
    topPct: number;
    widthPct: number;
    heightPct: number;
    progress: number; // 0..100
    kind: 'qr' | 'airgap';
  } | null>(null);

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
  const [downloadSpeedBps, setDownloadSpeedBps] = useState(0);
  const [downloadEtaSeconds, setDownloadEtaSeconds] = useState(0);
  const [downloadPaused, setDownloadPaused] = useState(false);
  const [resumeRecord, setResumeRecord] = useState<ResumeDownloadRecord | null>(null);
  const [downloadDone, setDownloadDone] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [blurShieldManual, setBlurShieldManual] = useState(false);
  const [windowBlurred, setWindowBlurred] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [now, setNow] = useState(Date.now());
  const uiLang: 'ur' | 'en' = t.switchLangLabel === 'EN' ? 'ur' : 'en';

  // Zero-Server Animated QR multi-frame capture refs & state
  const airGapRef = useRef<{ sessionId: string; total: number; chunks: Map<number, string> } | null>(null);
  const [airGapProgress, setAirGapProgress] = useState<{
    sessionId: string;
    total: number;
    captured: number[];
  } | null>(null);
  const [airGapReady, setAirGapReady] = useState<{
    sessionId: string;
    total: number;
    chunks: Map<number, string>;
  } | null>(null);
  const [airGapPin, setAirGapPin] = useState('');
  const [airGapDecrypting, setAirGapDecrypting] = useState(false);
  const [airGapError, setAirGapError] = useState<string | null>(null);
  const [airGapResult, setAirGapResult] = useState<{
    blob: Blob;
    meta: AirGapMeta;
    blobUrl: string;
  } | null>(null);
  const [airGapShowPreview, setAirGapShowPreview] = useState(false);

  useEffect(() => {
    return () => {
      if (airGapResult?.blobUrl) {
        URL.revokeObjectURL(airGapResult.blobUrl);
      }
    };
  }, [airGapResult]);

  // Clean up local decrypted object URLs to avoid retaining sensitive blobs in memory
  useEffect(() => {
    return () => {
      if (decryptedBlobUrl) {
        URL.revokeObjectURL(decryptedBlobUrl);
      }
    };
  }, [decryptedBlobUrl]);

  // Live WebSocket updates + progress relay channel for incoming transfer
  const { sendProgress } = useTransferSocket({
    code: incoming?.code ?? null,
    onUpdate: (updated) => {
      setIncoming(updated);
    },
  });

  // Check IndexedDB for any saved partial download whenever a transfer opens
  useEffect(() => {
    let active = true;
    if (!incoming?.code) {
      setResumeRecord(null);
      setDownloadPaused(false);
      return;
    }
    loadResumeState(incoming.code).then((saved) => {
      if (!active) return;
      if (saved && saved.totalSize === incoming.size && saved.receivedBytes < incoming.size) {
        setResumeRecord(saved);
        setDownloadedBytes(saved.receivedBytes);
        setDownloadProgress(Math.min(99, Math.round((saved.receivedBytes / incoming.size) * 100)));
      } else {
        setResumeRecord(null);
      }
    });
    return () => {
      active = false;
    };
  }, [incoming?.code, incoming?.size]);

  // Screenshot-blocking privacy overlay listeners (visibilitychange + blur)
  const blurShieldActive = Boolean(incoming?.blurProtected || blurShieldManual);
  useEffect(() => {
    if (!blurShieldActive) {
      setWindowBlurred(false);
      return;
    }
    const handleBlur = () => setWindowBlurred(true);
    const handleFocus = () => setWindowBlurred(false);
    const handleVisibility = () => {
      setWindowBlurred(document.visibilityState !== 'visible');
    };
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [blurShieldActive]);

  // Abort any in-flight stream on unmount (partial chunks remain saved in IndexedDB)
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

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
    if (snapTimerRef.current !== null) {
      clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setDetectedSnap(null);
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
    async (
      rawCodeOrUrl: string,
      notifyMode: 'scan' | 'open' | 'none',
      explicitKey?: string | null,
    ) => {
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
        if (notifyMode === 'scan') {
          params.set('notify', '1');
          params.set('device', getDeviceLabel());
        } else if (notifyMode === 'open') {
          params.set('notify', 'open');
          params.set('device', getDeviceLabel());
        }
        const query = params.toString() ? `?${params.toString()}` : '';
        const res = await fetch(`/api/transfers/${encodeURIComponent(code)}${query}`);
        if (res.status === 404) {
          setLookupError(t.codeNotFound);
          return;
        }
        const data = (await res.json()) as { transfer?: TransferInfo; error?: string };
        if (res.status === 410 && data.transfer) {
          setIncoming(data.transfer);
          setCodeInput('');
          return;
        }
        if (!res.ok || !data.transfer) {
          setLookupError(t.codeNotFound);
          return;
        }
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
      lookupTransfer(initialCode, 'open', initialKey ?? null);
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
                  // Project jsQR corner coordinates into viewfinder % space (accounting for object-cover)
                  const computeSnapBox = (progress: number, kind: 'qr' | 'airgap') => {
                    const vf = viewfinderRef.current;
                    const loc = decoded.location;
                    const minX = Math.min(loc.topLeftCorner.x, loc.topRightCorner.x, loc.bottomLeftCorner.x, loc.bottomRightCorner.x);
                    const maxX = Math.max(loc.topLeftCorner.x, loc.topRightCorner.x, loc.bottomLeftCorner.x, loc.bottomRightCorner.x);
                    const minY = Math.min(loc.topLeftCorner.y, loc.topRightCorner.y, loc.bottomLeftCorner.y, loc.bottomRightCorner.y);
                    const maxY = Math.max(loc.topLeftCorner.y, loc.topRightCorner.y, loc.bottomLeftCorner.y, loc.bottomRightCorner.y);
                    if (!vf || vf.clientWidth === 0 || vf.clientHeight === 0) {
                      return { leftPct: 26, topPct: 20, widthPct: 48, heightPct: 60, progress, kind };
                    }
                    const containerW = vf.clientWidth;
                    const containerH = vf.clientHeight;
                    const coverScale = Math.max(containerW / targetW, containerH / targetH);
                    const offsetX = (containerW - targetW * coverScale) / 2;
                    const offsetY = (containerH - targetH * coverScale) / 2;
                    const pad = 12;
                    const pxLeft = Math.max(8, minX * coverScale + offsetX - pad);
                    const pxTop = Math.max(8, minY * coverScale + offsetY - pad);
                    const pxRight = Math.min(containerW - 8, maxX * coverScale + offsetX + pad);
                    const pxBottom = Math.min(containerH - 8, maxY * coverScale + offsetY + pad);
                    return {
                      leftPct: (pxLeft / containerW) * 100,
                      topPct: (pxTop / containerH) * 100,
                      widthPct: Math.max(18, ((pxRight - pxLeft) / containerW) * 100),
                      heightPct: Math.max(22, ((pxBottom - pxTop) / containerH) * 100),
                      progress,
                      kind,
                    };
                  };

                  // 1. Check for Zero-Server Animated QR frame (QRA1:...)
                  const frame = parseAirGapFrame(decoded.data);
                  if (frame) {
                    let state = airGapRef.current;
                    if (!state || state.sessionId !== frame.sessionId || state.total !== frame.total) {
                      state = {
                        sessionId: frame.sessionId,
                        total: frame.total,
                        chunks: new Map<number, string>(),
                      };
                      airGapRef.current = state;
                    }
                    if (!state.chunks.has(frame.index)) {
                      state.chunks.set(frame.index, frame.data);
                      setAirGapProgress({
                        sessionId: state.sessionId,
                        total: state.total,
                        captured: Array.from(state.chunks.keys()).sort((a, b) => a - b),
                      });
                      if (typeof navigator.vibrate === 'function') {
                        navigator.vibrate(25);
                      }
                    }
                    const pct = Math.min(100, Math.round((state.chunks.size / state.total) * 100));
                    setDetectedSnap(computeSnapBox(pct, 'airgap'));
                    if (state.chunks.size === state.total) {
                      const completed = {
                        sessionId: state.sessionId,
                        total: state.total,
                        chunks: new Map(state.chunks),
                      };
                      airGapRef.current = null;
                      setAirGapProgress(null);
                      setAirGapReady(completed);
                      setAirGapError(null);
                      setDetectedSnap(null);
                      stopCamera();
                      if (typeof navigator.vibrate === 'function') {
                        navigator.vibrate([60, 40, 80]);
                      }
                      return;
                    }
                  } else {
                    const found = extractTransferCode(decoded.data);
                    if (found) {
                      // Snap frame + haptic tick + SVG decode ring fill before transition
                      const rawPayload = decoded.data;
                      if (typeof navigator.vibrate === 'function') {
                        navigator.vibrate(35);
                      }
                      setDetectedSnap(computeSnapBox(100, 'qr'));
                      if (snapTimerRef.current) clearTimeout(snapTimerRef.current);
                      snapTimerRef.current = setTimeout(() => {
                        setDetectedSnap(null);
                        lookupTransfer(rawPayload, 'scan');
                      }, 380);
                      return;
                    }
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
            lookupTransfer(decoded.data, 'scan');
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
    lookupTransfer(codeInput, 'open');
  };

  const handleAirGapDecrypt = async (e: FormEvent) => {
    e.preventDefault();
    if (!airGapReady || airGapDecrypting) return;
    const cleanPin = airGapPin.trim();
    if (!/^\d{4,6}$/.test(cleanPin)) {
      setAirGapError(t.pinInvalid);
      return;
    }
    setAirGapDecrypting(true);
    setAirGapError(null);
    try {
      const { blob, meta } = await reassembleAndDecryptAirGap(
        airGapReady.chunks,
        airGapReady.total,
        cleanPin,
      );
      const blobUrl = URL.createObjectURL(blob);
      setAirGapResult((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return { blob, meta, blobUrl };
      });
      setAirGapPin('');
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = meta.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      onRecordHistory({
        id: `airgap-${airGapReady.sessionId}-${Date.now()}`,
        direction: 'received',
        code: 'AIRGAP',
        fileName: meta.name,
        mimeType: meta.mimeType,
        size: blob.size,
        timestamp: Date.now(),
        peerDevice: 'Zero-Server QR',
        status: 'completed',
      });
    } catch {
      setAirGapError(t.e2eeDecryptFailed);
    } finally {
      setAirGapDecrypting(false);
    }
  };

  const resetAirGap = () => {
    airGapRef.current = null;
    setAirGapProgress(null);
    setAirGapReady(null);
    setAirGapPin('');
    setAirGapError(null);
    setAirGapShowPreview(false);
    setAirGapResult((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });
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

  const makeDownloadSessionId = () => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID().replace(/-/g, '');
    }
    return `dl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  };

  const handlePauseDownload = () => {
    if (!abortRef.current) return;
    setDownloadPaused(true);
    abortRef.current.abort();
  };

  const handleDiscardResume = async () => {
    if (incoming?.code) {
      await clearResumeState(incoming.code);
    }
    setResumeRecord(null);
    setDownloadPaused(false);
    setDownloadedBytes(0);
    setDownloadProgress(0);
    setDownloadSpeedBps(0);
    setDownloadEtaSeconds(0);
    setDownloadError(null);
  };

  const handleDownload = async (resumeFromSaved = false) => {
    if (!incoming || downloading || decrypting) return;

    if (incoming.encrypted && !encryptionKey) {
      setManualKeyError(t.e2eeKeyRequiredDesc);
      return;
    }

    const existing = resumeFromSaved ? resumeRecord : null;
    const startOffset =
      existing && existing.receivedBytes > 0 && existing.receivedBytes < incoming.size
        ? existing.receivedBytes
        : 0;
    const sessionId = existing?.sessionId || makeDownloadSessionId();
    const collectedChunks: ArrayBuffer[] =
      startOffset > 0 && existing ? [...existing.chunks] : [];
    let received = startOffset;

    if (startOffset === 0) {
      await clearResumeState(incoming.code);
      setResumeRecord(null);
    }

    setDownloading(true);
    setDownloadPaused(false);
    setDownloadError(null);
    setDownloadSpeedBps(0);
    setDownloadEtaSeconds(0);
    setDownloadedBytes(received);
    setDownloadProgress(
      incoming.size > 0 ? Math.min(99, Math.round((received / incoming.size) * 100)) : 0,
    );

    const controller = new AbortController();
    abortRef.current = controller;

    const deviceLabel = getDeviceLabel();
    const device = encodeURIComponent(deviceLabel);
    const downloadUrl = `/api/transfers/${encodeURIComponent(incoming.code)}/download?device=${device}&dlSession=${encodeURIComponent(sessionId)}`;
    const reqHeaders: Record<string, string> = {
      'X-Download-Session': sessionId,
    };
    if (unlockToken) {
      reqHeaders['X-Unlock-Token'] = unlockToken;
    }
    if (startOffset > 0) {
      reqHeaders['Range'] = `bytes=${startOffset}-`;
    }

    let bytesThisAttempt = 0;
    const attemptStartAt = Date.now();
    let lastIdbFlushAt = Date.now();
    let finalMeta: ResumeDownloadRecord = {
      code: incoming.code,
      sessionId,
      fileName: incoming.fileName,
      mimeType: incoming.mimeType,
      totalSize: incoming.size,
      receivedBytes: received,
      encrypted: Boolean(incoming.encrypted),
      updatedAt: Date.now(),
      chunks: collectedChunks,
    };

    try {
      const res = await fetch(downloadUrl, {
        headers: reqHeaders,
        signal: controller.signal,
      });
      if (res.status === 401) {
        setUnlockToken(null);
        setShowPreview(false);
        setUnlockError(t.pinRequiredDesc);
        return;
      }
      if (res.status === 410) {
        await clearResumeState(incoming.code);
        setResumeRecord(null);
        setDownloadError(incoming.revokedAt ? t.fileRevokedDesc : t.fileDeletedDesc);
        return;
      }
      if (res.status === 409) {
        setDownloadError(
          uiLang === 'ur'
            ? 'یہ ایک بار فائل اس وقت کسی اور سیشن میں ڈاؤنلوڈ ہو رہی ہے۔'
            : 'This one-time file is currently being downloaded in another session.',
        );
        return;
      }
      if (res.status === 416) {
        // Range invalid — restart fresh
        await clearResumeState(incoming.code);
        setResumeRecord(null);
        setDownloadError(t.codeNotFound);
        return;
      }
      if (!res.ok) {
        setDownloadError(t.codeNotFound);
        return;
      }

      // If server returned 200 instead of 206, restart clean from byte 0
      if (startOffset > 0 && res.status === 200) {
        collectedChunks.length = 0;
        received = 0;
        finalMeta.receivedBytes = 0;
      }

      const totalSize =
        Number(res.headers.get('X-Total-Size')) ||
        incoming.size ||
        (startOffset + (Number(res.headers.get('Content-Length')) || 0));
      finalMeta.totalSize = totalSize;

      let rawBytes: Uint8Array;
      if (res.body) {
        const reader = res.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value && value.byteLength > 0) {
            const copyBuf = value.slice().buffer as ArrayBuffer;
            collectedChunks.push(copyBuf);
            received += value.byteLength;
            bytesThisAttempt += value.byteLength;

            const elapsedSec = Math.max(0.05, (Date.now() - attemptStartAt) / 1000);
            const speedBps = Math.round(bytesThisAttempt / elapsedSec);
            const remaining = Math.max(0, totalSize - received);
            const etaSeconds = speedBps > 0 ? Math.ceil(remaining / speedBps) : 0;

            setDownloadedBytes(received);
            setDownloadSpeedBps(speedBps);
            setDownloadEtaSeconds(etaSeconds);
            if (totalSize > 0) {
              setDownloadProgress(Math.min(100, Math.round((received / totalSize) * 100)));
            }

            sendProgress({
              bytesReceived: received,
              totalBytes: totalSize,
              speedBps,
              etaSeconds,
              device: deviceLabel,
            });

            // Persist chunks to IndexedDB periodically (~500ms) for resume after drop
            if (Date.now() - lastIdbFlushAt >= 500) {
              lastIdbFlushAt = Date.now();
              finalMeta = { ...finalMeta, receivedBytes: received, chunks: collectedChunks, updatedAt: Date.now() };
              void saveResumeRecord(finalMeta);
            }
          }
        }
        rawBytes = assembleChunks(collectedChunks, totalSize);
      } else {
        const buf = await res.arrayBuffer();
        collectedChunks.push(buf);
        rawBytes = assembleChunks(collectedChunks, totalSize || buf.byteLength);
        setDownloadProgress(100);
        setDownloadedBytes(rawBytes.byteLength);
      }

      // Download complete — wipe temporary IndexedDB resume chunks
      await clearResumeState(incoming.code);
      setResumeRecord(null);
      setDownloadPaused(false);
      setDownloadProgress(100);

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
    } catch (err) {
      if (received > 0 && received < (finalMeta.totalSize || incoming.size)) {
        const snapshot: ResumeDownloadRecord = {
          ...finalMeta,
          receivedBytes: received,
          chunks: collectedChunks,
          updatedAt: Date.now(),
        };
        await saveResumeRecord(snapshot);
        setResumeRecord(snapshot);
        setDownloadPaused(true);
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          setDownloadError(t.downloadPausedDesc);
        }
      } else if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setDownloadError(t.codeNotFound);
      }
    } finally {
      abortRef.current = null;
      setDownloading(false);
      setDecrypting(false);
    }
  };

  // Zero-Server Animated QR Completed Capture / Decrypt Screen
  if (airGapReady) {
    const canPreview =
      Boolean(airGapResult) &&
      (airGapResult!.meta.mimeType === 'application/pdf' ||
        airGapResult!.meta.mimeType.startsWith('image/'));

    return (
      <div className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-7 space-y-5">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#EEF0F4] dark:border-[#1E293B]">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857] dark:text-[#6EE7B7]">
              <Radio className="h-3.5 w-3.5" />
              <span>{t.airGapBadge}</span>
            </div>
            <h2 className="mt-1 text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#F1F5F9]">
              {airGapResult ? airGapResult.meta.name : t.airGapReceivingTitle}
            </h2>
            <p className="mt-0.5 text-xs text-[#5B6678] dark:text-[#94A3B8]">
              {airGapReady.total} / {airGapReady.total} frames captured · {t.airGapZeroServerNote}
            </p>
          </div>
          {airGapResult && (
            <FileTypeIcon
              mimeType={airGapResult.meta.mimeType}
              fileName={airGapResult.meta.name}
              size="lg"
            />
          )}
        </div>

        {!airGapResult ? (
          <form onSubmit={handleAirGapDecrypt} className="space-y-4">
            <div className="rounded-2xl bg-[#ECFDF5] dark:bg-[#064E3B]/25 border border-[#A7F3D0] dark:border-[#065F46] p-4 text-xs text-[#065F46] dark:text-[#6EE7B7]">
              {t.airGapAllFramesCaptured}
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                dir="ltr"
                maxLength={6}
                autoFocus
                value={airGapPin}
                onChange={(e) => {
                  setAirGapPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                  if (airGapError) setAirGapError(null);
                }}
                placeholder={t.pinPlaceholder}
                className="min-h-[48px] flex-1 rounded-xl border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F1521] px-4 font-mono text-lg font-semibold tracking-[0.22em] text-[#0F172A] dark:text-[#F1F5F9] placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:tracking-normal"
              />
              <button
                type="submit"
                disabled={airGapDecrypting || airGapPin.length < 4}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#059669] px-6 py-3 text-sm font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
              >
                {airGapDecrypting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unlock className="h-4 w-4" />}
                <span>{t.e2eeDecryptBtn}</span>
              </button>
            </div>
            {airGapError && (
              <p role="alert" className="text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5]">
                {airGapError}
              </p>
            )}
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-2xl bg-[#D1FAE5]/70 dark:bg-[#064E3B]/40 px-4 py-3.5 text-sm font-semibold text-[#065F46] dark:text-[#6EE7B7]">
              <Check className="h-5 w-5 shrink-0" />
              <span>{t.e2eeDecryptedSuccess}</span>
            </div>

            {canPreview && airGapShowPreview && (
              <div className="overflow-hidden rounded-2xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#0B0F17]">
                {airGapResult.meta.mimeType.startsWith('image/') ? (
                  <img
                    src={airGapResult.blobUrl}
                    alt={airGapResult.meta.name}
                    className="mx-auto max-h-80 w-auto object-contain"
                  />
                ) : (
                  <iframe
                    src={airGapResult.blobUrl}
                    title={airGapResult.meta.name}
                    className="h-80 w-full border-0 bg-white"
                  />
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <a
                href={airGapResult.blobUrl}
                download={airGapResult.meta.name}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1E40AF]"
              >
                <Download className="h-4 w-4" />
                <span>{t.downloadAgain}</span>
              </a>
              {canPreview && (
                <button
                  type="button"
                  onClick={() => setAirGapShowPreview((p) => !p)}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#1A2233] px-5 py-3 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]"
                >
                  {airGapShowPreview ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  <span>{airGapShowPreview ? t.hidePreview : t.previewFile}</span>
                </button>
              )}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={resetAirGap}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] px-4 py-2 text-xs font-semibold text-[#334155] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
        >
          <QrCode className="h-4 w-4" />
          <span>{t.scanAnother}</span>
        </button>
      </div>
    );
  }

  // Geometry-matched morphing skeleton while loading transfer details
  if (lookupLoading && !incoming) {
    return <TransferSkeleton />;
  }

  // Incoming File Receive Screen
  if (incoming) {
    const isDead =
      incoming.status === 'expired' ||
      incoming.status === 'deleted' ||
      Boolean(incoming.revokedAt) ||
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
      <motion.div
        key={`incoming-${incoming.code}`}
        initial={{ opacity: 0, scale: 0.985 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-3xl bg-white dark:bg-[#131926] border border-[#E4E7EC] dark:border-[#232D3F] p-5 sm:p-7"
      >
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.03 }}
          className="flex items-center justify-between gap-3 pb-4 border-b border-[#EEF0F4] dark:border-[#1E293B]"
        >
          <div>
            <div className="text-xs font-medium text-[#5B6678] dark:text-[#94A3B8]">
              {t.incomingTitle} · <span dir="ltr" className="font-mono tabular-nums">{formatCodeDisplay(incoming.code)}</span>
            </div>
            <h2 className="mt-1 text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#F1F5F9] break-words">
              {effectiveName}
            </h2>
          </div>
          <FileTypeIcon mimeType={effectiveMime} fileName={effectiveName} size="lg" />
        </motion.div>

        {/* Quiet unboxed metadata (staggered reveal) */}
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.09 }}
          className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[#5B6678] dark:text-[#94A3B8] tabular-nums"
        >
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
        </motion.div>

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
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#FCD34D]/60 dark:border-[#78350F] bg-[#FEF3C7]/75 dark:bg-[#78350F]/25 px-4 py-3 text-xs text-[#92400E] dark:text-[#FCD34D]">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">{t.selfDestructTimerLabel}</div>
                <div className="mt-0.5 opacity-90">{t.oneTimeWarning}</div>
              </div>
            </div>
            <span
              dir="ltr"
              className="rounded-xl bg-[#92400E]/10 dark:bg-black/30 px-3 py-1.5 font-mono text-sm font-bold tabular-nums shrink-0"
            >
              {formatCountdown(incoming.expiresAt, now)}
            </span>
          </div>
        )}

        {/* Saved partial download resume banner (IndexedDB + HTTP Range) */}
        {resumeRecord && !downloading && !downloadDone && !isDead && !isPinLocked && !isKeyMissing && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#93C5FD]/80 dark:border-[#1E3A8A] bg-[#EFF6FF] dark:bg-[#1E3A8A]/25 px-4 py-3">
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-semibold text-[#1E3A8A] dark:text-[#93C5FD]">
                {t.resumeAvailableTitle} ·{' '}
                <span className="font-mono tabular-nums">
                  {Math.min(99, Math.round((resumeRecord.receivedBytes / Math.max(1, incoming.size)) * 100))}%
                </span>
              </div>
              <div className="text-[11px] text-[#1E40AF]/85 dark:text-[#BFDBFE] tabular-nums">
                {formatBytes(resumeRecord.receivedBytes)} / {formatBytes(incoming.size)} — {t.resumeAvailableDesc}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleDownload(true)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{t.resumeBtn}</span>
              </button>
              <button
                type="button"
                onClick={handleDiscardResume}
                className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-[#93C5FD] dark:border-[#334155] px-3 py-1.5 text-xs font-medium text-[#1E3A8A] dark:text-[#CBD5E1] hover:bg-white/60 dark:hover:bg-[#1E293B]"
              >
                {t.startOverBtn}
              </button>
            </div>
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

        {/* Inline safe preview for PDF & Images with optional Screenshot Blur Shield */}
        {!isDead && !isPinLocked && canPreview && showPreview && previewUrl && (
          <div className="relative mt-5 overflow-hidden rounded-2xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#0B0F17] select-none print:hidden">
            <div className={`transition-all duration-200 ${windowBlurred && blurShieldActive ? 'blur-2xl scale-105 opacity-35' : ''}`}>
              {isImage ? (
                <img
                  src={previewUrl}
                  alt={effectiveName}
                  draggable={false}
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
            {windowBlurred && blurShieldActive && (
              <div
                onClick={() => setWindowBlurred(false)}
                className="absolute inset-0 flex flex-col items-center justify-center bg-[#0F172A]/75 px-6 text-center text-white backdrop-blur-xl cursor-pointer"
              >
                <ShieldCheck className="h-9 w-9 text-[#C4B5FD]" />
                <div className="mt-3 text-sm font-semibold">{t.blurOverlayTitle}</div>
                <div className="mt-1 max-w-xs text-xs text-[#CBD5E1]">{t.blurOverlayDesc}</div>
              </div>
            )}
          </div>
        )}

        {/* Matrix download progress with speed, ETA, and Pause button */}
        {(downloading || decrypting) && (
          <div className="mt-5 flex flex-col sm:flex-row items-center gap-5 rounded-2xl bg-[#F8FAFC] dark:bg-[#0B0F17] p-4 border border-[#EEF0F4] dark:border-[#1E293B]">
            <MatrixTransferLoader progress={downloadProgress} complete={false} size="sm" />
            <div className="w-full flex-1 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#0F172A] dark:text-[#F1F5F9] tabular-nums">
                <span>
                  {decrypting
                    ? t.e2eeDecrypting
                    : `${t.downloadingFile} ${downloadProgress}%${
                        downloadEtaSeconds > 0
                          ? ` — ${formatEta(downloadEtaSeconds, uiLang)} ${t.remainingLabel}`
                          : ''
                      }`}
                </span>
                <span>
                  {formatBytes(downloadedBytes)} / {formatBytes(incoming.size)}
                  {downloadSpeedBps > 0 ? ` · ${formatBytes(downloadSpeedBps)}/s` : ''}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-[#1E293B]">
                <div
                  className="h-full rounded-full bg-[#1D4ED8] transition-all duration-150"
                  style={{ width: `${downloadProgress}%` }}
                />
              </div>
              {downloading && !decrypting && (
                <div className="flex justify-end pt-0.5">
                  <button
                    type="button"
                    onClick={handlePauseDownload}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#131926] px-3 py-1 text-[11px] font-semibold text-[#334155] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
                  >
                    <Pause className="h-3 w-3" />
                    <span>{t.pauseDownloadBtn}</span>
                  </button>
                </div>
              )}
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
            {downloadError ||
              (incoming.revokedAt
                ? t.fileRevokedDesc
                : incoming.status === 'deleted'
                  ? t.fileDeletedDesc
                  : t.fileExpiredDesc)}
          </div>
        )}

        {/* Action buttons (staggered reveal) */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.15 }}
          className="mt-6 flex flex-col sm:flex-row flex-wrap gap-3"
        >
          {!isDead && !isPinLocked && !isKeyMissing && (
            <button
              type="button"
              onClick={() => handleDownload(Boolean(resumeRecord))}
              disabled={downloading || decrypting}
              className="inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] active:scale-[0.98] disabled:opacity-60"
            >
              {downloading || decrypting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : resumeRecord || downloadPaused ? (
                <Play className="h-5 w-5" />
              ) : (
                <Download className="h-5 w-5" />
              )}
              <span>
                {downloadDone
                  ? t.downloadAgain
                  : resumeRecord || downloadPaused
                    ? t.resumeBtn
                    : incoming.encrypted
                      ? t.e2eeDecryptBtn
                      : t.downloadFile}
              </span>
            </button>
          )}

          {!isDead && !isPinLocked && canPreview && (
            <>
              <button
                type="button"
                onClick={() => setShowPreview((p) => !p)}
                className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#1A2233] px-5 py-3 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] transition-colors hover:bg-[#EEF2F6] dark:hover:bg-[#232D3F]"
              >
                {showPreview ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                <span>{showPreview ? t.hidePreview : t.previewFile}</span>
              </button>
              {showPreview && !incoming.blurProtected && (
                <button
                  type="button"
                  onClick={() => setBlurShieldManual((prev) => !prev)}
                  className={`inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border px-4 py-3 text-xs font-semibold transition-colors ${
                    blurShieldManual
                      ? 'border-[#7C3AED] bg-[#7C3AED]/10 text-[#6D28D9] dark:text-[#C4B5FD]'
                      : 'border-[#E4E7EC] dark:border-[#232D3F] bg-[#F8FAFC] dark:bg-[#1A2233] text-[#475569] dark:text-[#CBD5E1]'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>{t.blurToggleBtn}</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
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
              setDownloadPaused(false);
              setResumeRecord(null);
              setDownloadSpeedBps(0);
              setDownloadEtaSeconds(0);
              setBlurShieldManual(false);
              setShowPreview(false);
            }}
            className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl border border-[#E4E7EC] dark:border-[#232D3F] px-5 py-3 text-sm font-semibold text-[#334155] dark:text-[#CBD5E1] transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B]"
          >
            <QrCode className="h-4 w-4" />
            <span>{t.scanAnother}</span>
          </button>
        </motion.div>
      </motion.div>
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
        <div
          ref={viewfinderRef}
          className="relative mt-5 aspect-[4/3] sm:aspect-[16/10] w-full overflow-hidden rounded-2xl bg-[#0F172A]"
        >
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
          />

          {cameraActive ? (
            <>
              {/* Subtle vignette + breathing viewfinder OR snapped QR frame with SVG decode ring */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
                {detectedSnap ? (
                  <motion.div
                    initial={{ scale: 1.18, opacity: 0.65 }}
                    animate={{
                      scale: 1,
                      opacity: 1,
                      left: `${detectedSnap.leftPct}%`,
                      top: `${detectedSnap.topPct}%`,
                      width: `${detectedSnap.widthPct}%`,
                      height: `${detectedSnap.heightPct}%`,
                    }}
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className="absolute rounded-2xl"
                  >
                    <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-xl border-l-4 border-t-4 border-[#34D399]" />
                    <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-xl border-r-4 border-t-4 border-[#34D399]" />
                    <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-xl border-b-4 border-l-4 border-[#34D399]" />
                    <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-xl border-b-4 border-r-4 border-[#34D399]" />
                    {/* Circular SVG decode progress ring */}
                    <div className="absolute inset-0 flex items-center justify-center">
                      <svg viewBox="0 0 64 64" className="h-16 w-16 drop-shadow-md">
                        <circle
                          cx="32"
                          cy="32"
                          r="26"
                          fill="rgba(15,23,42,0.55)"
                          stroke="rgba(255,255,255,0.25)"
                          strokeWidth="4"
                        />
                        <motion.circle
                          cx="32"
                          cy="32"
                          r="26"
                          fill="none"
                          stroke={detectedSnap.kind === 'airgap' ? '#34D399' : '#60A5FA'}
                          strokeWidth="4"
                          strokeLinecap="round"
                          transform="rotate(-90 32 32)"
                          strokeDasharray={163.36}
                          initial={{ strokeDashoffset: 163.36 }}
                          animate={{
                            strokeDashoffset: 163.36 * (1 - Math.min(100, Math.max(0, detectedSnap.progress)) / 100),
                          }}
                          transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
                        />
                        <text
                          x="32"
                          y="36"
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize="12"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {detectedSnap.progress}%
                        </text>
                      </svg>
                    </div>
                  </motion.div>
                ) : (
                  <div className="animate-viewfinder-breathe relative h-56 w-56 rounded-2xl">
                    <span className="absolute left-0 top-0 h-8 w-8 rounded-tl-xl border-l-4 border-t-4 border-white/95" />
                    <span className="absolute right-0 top-0 h-8 w-8 rounded-tr-xl border-r-4 border-t-4 border-white/95" />
                    <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-xl border-b-4 border-l-4 border-white/95" />
                    <span className="absolute bottom-0 right-0 h-8 w-8 rounded-br-xl border-b-4 border-r-4 border-white/95" />
                    <span className="animate-scanline absolute left-3 right-3 top-2 h-1 rounded-full bg-gradient-to-r from-transparent via-[#60A5FA] to-transparent shadow-[0_0_14px_rgba(96,165,250,0.85)]" />
                  </div>
                )}
              </div>
              <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-black/65 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
                {airGapProgress
                  ? `${t.airGapReceivingTitle}: ${airGapProgress.captured.length} / ${airGapProgress.total}`
                  : t.scanningHint}
              </div>
              {airGapProgress && (
                <div className="absolute top-3 left-3 right-3 rounded-xl bg-black/75 p-2.5 backdrop-blur-sm text-white">
                  <div className="flex items-center justify-between text-[11px] font-semibold mb-1.5 tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Radio className="h-3 w-3 text-[#34D399]" />
                      <span>{t.airGapBadge}</span>
                    </span>
                    <span>
                      {airGapProgress.captured.length} / {airGapProgress.total}
                    </span>
                  </div>
                  <div
                    className="grid gap-1"
                    style={{
                      gridTemplateColumns: `repeat(${Math.min(airGapProgress.total, 16)}, minmax(0, 1fr))`,
                    }}
                  >
                    {Array.from({ length: airGapProgress.total }, (_, idx) => {
                      const done = airGapProgress.captured.includes(idx + 1);
                      return (
                        <span
                          key={idx}
                          className={`h-1.5 rounded-full ${done ? 'bg-[#34D399]' : 'bg-white/25'}`}
                        />
                      );
                    })}
                  </div>
                </div>
              )}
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
