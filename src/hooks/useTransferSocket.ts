import { useCallback, useEffect, useRef } from 'react';
import type {
  TransferInfo,
  TransferProgressPayload,
  TransferReadReceiptPayload,
  WSServerMessage,
} from '../types.ts';

interface Options {
  code: string | null;
  onUpdate: (transfer: TransferInfo) => void;
  onProgress?: (progress: TransferProgressPayload) => void;
  onReadReceipt?: (receipt: TransferReadReceiptPayload) => void;
  onNotFound?: () => void;
}

export interface ProgressReport {
  bytesReceived: number;
  totalBytes: number;
  speedBps: number;
  etaSeconds: number;
  device: string;
}

export function useTransferSocket({
  code,
  onUpdate,
  onProgress,
  onReadReceipt,
  onNotFound,
}: Options): { sendProgress: (report: ProgressReport) => void } {
  const onUpdateRef = useRef(onUpdate);
  const onProgressRef = useRef(onProgress);
  const onReadReceiptRef = useRef(onReadReceipt);
  const onNotFoundRef = useRef(onNotFound);
  const wsRef = useRef<WebSocket | null>(null);
  const lastSentProgressRef = useRef<number>(0);

  onUpdateRef.current = onUpdate;
  onProgressRef.current = onProgress;
  onReadReceiptRef.current = onReadReceipt;
  onNotFoundRef.current = onNotFound;

  useEffect(() => {
    if (!code) return;

    let cancelled = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let attempts = 0;

    const reconcileViaHttp = async () => {
      try {
        const res = await fetch(`/api/transfers/${encodeURIComponent(code)}`);
        if (cancelled) return;
        if (res.status === 404) {
          onNotFoundRef.current?.();
          return;
        }
        if (res.ok || res.status === 410) {
          const data = (await res.json()) as { transfer?: TransferInfo };
          if (!cancelled && data.transfer) {
            onUpdateRef.current(data.transfer);
            if (data.transfer.downloadProgress) {
              onProgressRef.current?.(data.transfer.downloadProgress);
            }
          }
        }
      } catch {
        // Silent retry on next reconnect
      }
    };

    const connect = () => {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;

      try {
        ws = new WebSocket(url);
        wsRef.current = ws;
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        attempts = 0;
        ws?.send(JSON.stringify({ type: 'subscribe', code }));
        if (pingTimer) clearInterval(pingTimer);
        pingTimer = setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 25_000);
      };

      ws.onmessage = (event) => {
        let msg: WSServerMessage;
        try {
          msg = JSON.parse(String(event.data)) as WSServerMessage;
        } catch {
          return;
        }
        if (msg.type === 'transfer:state' || msg.type === 'transfer:updated') {
          onUpdateRef.current(msg.transfer);
          if (msg.transfer.downloadProgress) {
            onProgressRef.current?.(msg.transfer.downloadProgress);
          }
        } else if (msg.type === 'transfer:progress') {
          onProgressRef.current?.(msg.progress);
        } else if (msg.type === 'transfer:read_receipt') {
          onReadReceiptRef.current?.(msg.receipt);
        } else if (msg.type === 'transfer:not_found') {
          onNotFoundRef.current?.();
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        if (!cancelled) {
          scheduleReconnect();
        }
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    const scheduleReconnect = () => {
      if (cancelled) return;
      attempts += 1;
      const delay = Math.min(8000, 1000 * Math.pow(1.4, Math.min(attempts, 5)));
      reconnectTimer = setTimeout(() => {
        reconcileViaHttp();
        connect();
      }, delay);
    };

    connect();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        reconcileViaHttp();
        if (!ws || ws.readyState === WebSocket.CLOSED) {
          connect();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      if (ws) {
        ws.onclose = null;
        ws.close();
      }
    };
  }, [code]);

  const sendProgress = useCallback((report: ProgressReport) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const now = Date.now();
    const isComplete = report.bytesReceived >= report.totalBytes;
    if (!isComplete && now - lastSentProgressRef.current < 400) return;
    lastSentProgressRef.current = now;
    try {
      ws.send(
        JSON.stringify({
          type: 'download:progress',
          bytesReceived: report.bytesReceived,
          totalBytes: report.totalBytes,
          speedBps: report.speedBps,
          etaSeconds: report.etaSeconds,
          device: report.device,
        }),
      );
    } catch {
      // Ignore transient socket send failures
    }
  }, []);

  return { sendProgress };
}
