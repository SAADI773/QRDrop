import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import multer from 'multer';
import { WebSocketServer, WebSocket } from 'ws';
import type { TransferEvent, TransferInfo, TransferStatus } from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_LENGTH = 6;
const CODE_REGEX = /^[A-Z0-9]{6}$/;

const SAFE_PREVIEW_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const UPLOAD_DIR = path.resolve(os.tmpdir(), 'qrdrop-uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

interface StoredTransfer {
  code: string;
  fileName: string;
  mimeType: string;
  size: number;
  storedFileName: string;
  createdAt: number;
  expiresAt: number;
  oneTime: boolean;
  senderDevice: string;
  deleteToken: string;
  status: TransferStatus;
  downloadCount: number;
  scanCount: number;
  lastReceiverDevice?: string;
  events: TransferEvent[];
  fileDeleted: boolean;
  oneTimeCleanupTimer?: ReturnType<typeof setTimeout>;
}

const transfers = new Map<string, StoredTransfer>();
const roomSockets = new Map<string, Set<WebSocket>>();

function generateCode(): string {
  let code = '';
  do {
    const bytes = crypto.randomBytes(CODE_LENGTH);
    code = '';
    for (let i = 0; i < CODE_LENGTH; i++) {
      code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
  } while (transfers.has(code));
  return code;
}

function sanitizeDisplayFileName(rawName: string): string {
  const base = rawName.split(/[\\/]/).pop() || 'file';
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_')
    .trim()
    .slice(0, 180);
  return cleaned.length > 0 ? cleaned : 'file';
}

function sanitizeDeviceLabel(raw: unknown): string {
  if (typeof raw !== 'string') return 'Unknown device';
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 48);
  return cleaned.length > 0 ? cleaned : 'Unknown device';
}

function buildContentDisposition(disposition: 'attachment' | 'inline', fileName: string): string {
  const asciiFallback =
    fileName
      .replace(/[^\x20-\x7E]/g, '_')
      .replace(/["\\;]/g, '_')
      .trim() || 'download';
  const utf8Encoded = encodeURIComponent(fileName).replace(
    /['()]/g,
    (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase(),
  );
  return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${utf8Encoded}`;
}

function resolveStoredFile(storedFileName: string): string | null {
  if (path.basename(storedFileName) !== storedFileName) {
    return null;
  }
  const resolved = path.resolve(UPLOAD_DIR, storedFileName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function safeUnlink(storedFileName: string): void {
  const resolved = resolveStoredFile(storedFileName);
  if (!resolved) return;
  try {
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // Best-effort cleanup
  }
}

function toPublicTransfer(record: StoredTransfer): TransferInfo {
  return {
    code: record.code,
    fileName: record.fileName,
    mimeType: record.mimeType,
    size: record.size,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    oneTime: record.oneTime,
    senderDevice: record.senderDevice,
    status: record.status,
    downloadCount: record.downloadCount,
    scanCount: record.scanCount,
    lastReceiverDevice: record.lastReceiverDevice,
    previewable: SAFE_PREVIEW_MIMES.has(record.mimeType),
    events: record.events.slice(-20),
  };
}

function pushEvent(
  record: StoredTransfer,
  type: TransferEvent['type'],
  device?: string,
): void {
  record.events.push({
    id: crypto.randomBytes(6).toString('hex'),
    type,
    device,
    timestamp: Date.now(),
  });
  if (record.events.length > 30) {
    record.events = record.events.slice(-30);
  }
}

function broadcastTransfer(code: string, payload: unknown): void {
  const sockets = roomSockets.get(code);
  if (!sockets || sockets.size === 0) return;
  const raw = JSON.stringify(payload);
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }
}

function normalizeCode(raw: string): string | null {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return CODE_REGEX.test(clean) ? clean : null;
}

function isExpired(record: StoredTransfer): boolean {
  return Date.now() >= record.expiresAt;
}

function expireRecord(record: StoredTransfer): void {
  if (record.status === 'expired' || record.status === 'deleted') return;
  if (record.oneTimeCleanupTimer) {
    clearTimeout(record.oneTimeCleanupTimer);
    record.oneTimeCleanupTimer = undefined;
  }
  record.status = 'expired';
  if (!record.fileDeleted) {
    safeUnlink(record.storedFileName);
    record.fileDeleted = true;
  }
  pushEvent(record, 'expired');
  broadcastTransfer(record.code, {
    type: 'transfer:updated',
    transfer: toPublicTransfer(record),
  });
}

// Cleanup expired transfers every 60 seconds and prune old metadata after 2 hours
setInterval(() => {
  const now = Date.now();
  for (const [code, record] of transfers.entries()) {
    if (now >= record.expiresAt && record.status !== 'expired' && record.status !== 'deleted') {
      expireRecord(record);
    }
    if (now >= record.expiresAt + 2 * 60 * 60 * 1000) {
      if (!record.fileDeleted) {
        safeUnlink(record.storedFileName);
        record.fileDeleted = true;
      }
      transfers.delete(code);
      roomSockets.delete(code);
    }
  }
}, 60_000).unref();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, _file, cb) => {
    cb(null, `${crypto.randomUUID()}.bin`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));

// Security headers for API routes
app.use('/api', (_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Upload a file and create a live QR transfer session
app.post('/api/transfers', (req: Request, res: Response) => {
  upload.single('file')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'FILE_TOO_LARGE', maxBytes: MAX_FILE_SIZE_BYTES });
        return;
      }
      res.status(400).json({ error: 'UPLOAD_ERROR' });
      return;
    }
    if (err) {
      res.status(500).json({ error: 'UPLOAD_FAILED' });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'NO_FILE' });
      return;
    }

    // Properly decode UTF-8 filenames sent by browsers in multipart headers
    let originalName = file.originalname || 'file';
    try {
      const latin1Buf = Buffer.from(originalName, 'latin1');
      const utf8Decoded = latin1Buf.toString('utf8');
      if (!utf8Decoded.includes('\uFFFD')) {
        originalName = utf8Decoded;
      }
    } catch {
      // Keep originalName as fallback
    }

    const ttlRaw = Number(req.body?.ttlMinutes);
    const allowedTtls = new Set([15, 30, 60]);
    const ttlMinutes = allowedTtls.has(ttlRaw) ? ttlRaw : 30;
    const oneTime = req.body?.oneTime === 'true' || req.body?.oneTime === '1';
    const senderDevice = sanitizeDeviceLabel(req.body?.senderDevice);
    const mimeType =
      typeof file.mimetype === 'string' && file.mimetype.length > 0 && file.mimetype.length <= 120
        ? file.mimetype.toLowerCase()
        : 'application/octet-stream';

    const now = Date.now();
    const code = generateCode();
    const deleteToken = crypto.randomBytes(24).toString('base64url');
    const record: StoredTransfer = {
      code,
      fileName: sanitizeDisplayFileName(originalName),
      mimeType,
      size: file.size,
      storedFileName: file.filename,
      createdAt: now,
      expiresAt: now + ttlMinutes * 60 * 1000,
      oneTime,
      senderDevice,
      deleteToken,
      status: 'active',
      downloadCount: 0,
      scanCount: 0,
      events: [],
      fileDeleted: false,
    };

    pushEvent(record, 'created', senderDevice);
    transfers.set(code, record);

    res.status(201).json({
      transfer: toPublicTransfer(record),
      deleteToken,
    });
  });
});

// Get transfer metadata (and optionally record a scan event)
app.get('/api/transfers/:code', (req: Request, res: Response) => {
  const code = normalizeCode(req.params.code || '');
  if (!code) {
    res.status(400).json({ error: 'INVALID_CODE' });
    return;
  }

  const record = transfers.get(code);
  if (!record) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }

  if (isExpired(record) && record.status !== 'expired' && record.status !== 'deleted') {
    expireRecord(record);
  }

  const notifyScan = req.query.notify === '1';
  if (notifyScan && !record.fileDeleted && record.status !== 'expired' && record.status !== 'deleted') {
    const device = sanitizeDeviceLabel(req.query.device);
    record.scanCount += 1;
    record.lastReceiverDevice = device;
    if (record.status === 'active') {
      record.status = 'scanned';
    }
    pushEvent(record, 'scanned', device);
    broadcastTransfer(code, {
      type: 'transfer:updated',
      transfer: toPublicTransfer(record),
    });
  }

  res.json({ transfer: toPublicTransfer(record) });
});

function matchesSafePreviewMagicBytes(filePath: string, mimeType: string): boolean {
  let fd: number | null = null;
  try {
    fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, header, 0, 12, 0);
    if (bytesRead < 4) return false;
    if (mimeType === 'application/pdf') {
      return header.subarray(0, 5).toString('ascii') === '%PDF-';
    }
    if (mimeType === 'image/png') {
      return header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47;
    }
    if (mimeType === 'image/jpeg') {
      return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    }
    if (mimeType === 'image/gif') {
      const sig = header.subarray(0, 6).toString('ascii');
      return sig === 'GIF87a' || sig === 'GIF89a';
    }
    if (mimeType === 'image/webp') {
      return (
        bytesRead >= 12 &&
        header.subarray(0, 4).toString('ascii') === 'RIFF' &&
        header.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close error
      }
    }
  }
}

// Safe inline preview for images & PDFs only
app.get('/api/transfers/:code/preview', (req: Request, res: Response) => {
  const code = normalizeCode(req.params.code || '');
  if (!code) {
    res.status(400).json({ error: 'INVALID_CODE' });
    return;
  }

  const record = transfers.get(code);
  if (!record || isExpired(record) || record.fileDeleted || record.status === 'deleted') {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }

  if (!SAFE_PREVIEW_MIMES.has(record.mimeType)) {
    res.status(415).json({ error: 'PREVIEW_UNSUPPORTED' });
    return;
  }

  const filePath = resolveStoredFile(record.storedFileName);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'FILE_MISSING' });
    return;
  }

  if (!matchesSafePreviewMagicBytes(filePath, record.mimeType)) {
    res.status(415).json({ error: 'PREVIEW_UNSUPPORTED' });
    return;
  }

  res.setHeader('Content-Type', record.mimeType);
  res.setHeader('Content-Length', String(record.size));
  res.setHeader('Content-Disposition', buildContentDisposition('inline', record.fileName));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (record.mimeType.startsWith('image/')) {
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self';");
  }

  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({ error: 'STREAM_ERROR' });
    }
  });
  stream.pipe(res);
});

// Stream file download with live WebSocket status events
app.get('/api/transfers/:code/download', (req: Request, res: Response) => {
  const code = normalizeCode(req.params.code || '');
  if (!code) {
    res.status(400).json({ error: 'INVALID_CODE' });
    return;
  }

  const record = transfers.get(code);
  if (!record) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }

  if (isExpired(record)) {
    expireRecord(record);
    res.status(410).json({ error: 'EXPIRED' });
    return;
  }

  if (record.fileDeleted || record.status === 'deleted') {
    res.status(410).json({ error: 'DELETED' });
    return;
  }

  const filePath = resolveStoredFile(record.storedFileName);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'FILE_MISSING' });
    return;
  }

  const device = sanitizeDeviceLabel(req.query.device);
  record.lastReceiverDevice = device;
  record.status = 'downloading';
  pushEvent(record, 'downloading', device);
  broadcastTransfer(code, {
    type: 'transfer:updated',
    transfer: toPublicTransfer(record),
  });

  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Length', String(record.size));
  res.setHeader('Content-Disposition', buildContentDisposition('attachment', record.fileName));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-File-Name', encodeURIComponent(record.fileName));
  res.setHeader('X-File-Mime', record.mimeType);

  let streamFinished = false;
  const stream = fs.createReadStream(filePath);

  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({ error: 'STREAM_ERROR' });
    }
  });

  res.on('finish', () => {
    streamFinished = true;
    record.downloadCount += 1;
    record.status = 'completed';
    pushEvent(record, 'completed', device);
    broadcastTransfer(code, {
      type: 'transfer:updated',
      transfer: toPublicTransfer(record),
    });

    if (record.oneTime && !record.fileDeleted && !record.oneTimeCleanupTimer) {
      record.oneTimeCleanupTimer = setTimeout(() => {
        if (!record.fileDeleted) {
          safeUnlink(record.storedFileName);
          record.fileDeleted = true;
        }
        record.status = 'deleted';
        pushEvent(record, 'deleted');
        broadcastTransfer(code, {
          type: 'transfer:updated',
          transfer: toPublicTransfer(record),
        });
      }, 4000);
    }
  });

  res.on('close', () => {
    if (!streamFinished) {
      stream.destroy();
      if (record.status === 'downloading') {
        record.status = record.downloadCount > 0 ? 'completed' : 'scanned';
        broadcastTransfer(code, {
          type: 'transfer:updated',
          transfer: toPublicTransfer(record),
        });
      }
    }
  });

  stream.pipe(res);
});

// Delete a transfer early (requires sender's deleteToken)
app.delete('/api/transfers/:code', (req: Request, res: Response) => {
  const code = normalizeCode(req.params.code || '');
  if (!code) {
    res.status(400).json({ error: 'INVALID_CODE' });
    return;
  }

  const record = transfers.get(code);
  if (!record) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }

  const provided = req.header('X-Delete-Token') || '';
  const expectedBuf = Buffer.from(record.deleteToken);
  const providedBuf = Buffer.from(provided);
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    res.status(403).json({ error: 'FORBIDDEN' });
    return;
  }

  if (record.oneTimeCleanupTimer) {
    clearTimeout(record.oneTimeCleanupTimer);
    record.oneTimeCleanupTimer = undefined;
  }

  if (!record.fileDeleted) {
    safeUnlink(record.storedFileName);
    record.fileDeleted = true;
  }

  record.status = 'deleted';
  pushEvent(record, 'deleted');
  broadcastTransfer(code, {
    type: 'transfer:updated',
    transfer: toPublicTransfer(record),
  });

  res.json({ ok: true, transfer: toPublicTransfer(record) });
});

// Fallback JSON error handler for /api
app.use('/api', (_err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  res.status(500).json({ error: 'SERVER_ERROR' });
});

async function startServer() {
  const httpServer = http.createServer(app);

  // Real-time WebSocket server on /ws for live transfer status updates
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
  const aliveMap = new WeakMap<WebSocket, boolean>();
  const socketRoomMap = new WeakMap<WebSocket, string>();

  wss.on('connection', (ws) => {
    aliveMap.set(ws, true);

    ws.on('pong', () => {
      aliveMap.set(ws, true);
    });

    ws.on('message', (data) => {
      let msg: { type?: string; code?: string };
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
        return;
      }

      if (msg.type === 'subscribe' && typeof msg.code === 'string') {
        const code = normalizeCode(msg.code);
        if (!code) return;

        // Leave previous room if any
        const prevRoom = socketRoomMap.get(ws);
        if (prevRoom && prevRoom !== code) {
          const prevSet = roomSockets.get(prevRoom);
          if (prevSet) {
            prevSet.delete(ws);
            if (prevSet.size === 0) roomSockets.delete(prevRoom);
          }
        }

        let set = roomSockets.get(code);
        if (!set) {
          set = new Set();
          roomSockets.set(code, set);
        }
        set.add(ws);
        socketRoomMap.set(ws, code);

        const record = transfers.get(code);
        if (ws.readyState === WebSocket.OPEN) {
          if (!record) {
            ws.send(JSON.stringify({ type: 'transfer:not_found', code }));
          } else {
            if (isExpired(record) && record.status !== 'expired' && record.status !== 'deleted') {
              expireRecord(record);
            }
            ws.send(
              JSON.stringify({
                type: 'transfer:state',
                transfer: toPublicTransfer(record),
              }),
            );
          }
        }
      }
    });

    ws.on('close', () => {
      const room = socketRoomMap.get(ws);
      if (room) {
        const set = roomSockets.get(room);
        if (set) {
          set.delete(ws);
          if (set.size === 0) roomSockets.delete(room);
        }
      }
    });
  });

  const pingInterval = setInterval(() => {
    for (const ws of wss.clients) {
      if (aliveMap.get(ws) === false) {
        ws.terminate();
        continue;
      }
      aliveMap.set(ws, false);
      ws.ping();
    }
  }, 30_000);
  pingInterval.unref();

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/|\/ws).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`QR Drop server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start QR Drop server:', err);
  process.exit(1);
});
