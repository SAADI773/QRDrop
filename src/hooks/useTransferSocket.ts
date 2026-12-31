import { useEffect, useRef } from 'react';
import type { TransferInfo, WSServerMessage } from '../types.ts';

interface Options {
  code: string | null;
  onUpdate: (transfer: TransferInfo) => void;
  onNotFound?: () => void;
}

export function useTransferSocket({ code, onUpdate, onNotFound }: Options): void {
  const onUpdateRef = useRef(onUpdate);
  const onNotFoundRef = useRef(onNotFound);
  onUpdateRef.current = onUpdate;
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
        if (res.ok) {
          const data = (await res.json()) as { transfer: TransferInfo };
          if (!cancelled && data.transfer) {
            onUpdateRef.current(data.transfer);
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
        } else if (msg.type === 'transfer:not_found') {
          onNotFoundRef.current?.();
        }
      };

      ws.onclose = () => {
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
      if (ws) {
        ws.onclose = null;
        ws.close();
      }
    };
  }, [code]);
}
