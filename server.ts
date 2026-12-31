import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import multer from 'multer';
import { ZipArchive } from 'archiver';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  AdminOverview,
  AuditLogEntry,
  AuthUser,
  SystemSettings,
  TransferEvent,
  TransferInfo,
  TransferStatus,
  UserRole,
} from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const HARD_MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB ceiling
const MAX_BUNDLE_FILES = 20;
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_LENGTH = 6;
const CODE_REGEX = /^[A-Z0-9]{6}$/;
const PIN_REGEX = /^\d{4,6}$/;
const UNLOCK_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_PIN_TOTAL_ATTEMPTS = 15;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SAFE_PREVIEW_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const UPLOAD_DIR = path.resolve(os.tmpdir(), 'qrdrop-uploads');
const STORE_PATH = path.resolve(os.tmpdir(), 'qrdrop-admin-store.json');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

interface StoredUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: 'active' | 'suspended';
  passwordHash: string; // scrypt salt:hash (empty for ephemeral guest)
  createdAt: number;
  lastLoginAt: number;
  transfersCount: number;
}

interface StoredSession {
  tokenHash: string;
  userId: string;
  expiresAt: number;
}

interface StoredTransfer {
  code: string;
  fileName: string;
  mimeType: string;
  size: number;
  storedFileName: string;
  createdAt: number;
  expiresAt: number;
  oneTime: boolean;
  encrypted?: boolean;
  bundleCount?: number;
  bundleFiles?: string[];
  pinHash?: string; // scrypt salt:hash for optional 4-6 digit PIN
  pinFailedAttempts: number;
  pinLockedUntil?: number;
  unlockTokens: Map<string, number>; // sha256(unlockToken) -> expiresAt
  senderDevice: string;
  ownerUserId?: string;
  deleteToken: string;
  status: TransferStatus;
  downloadCount: number;
  activeDownloadCount: number;
  scanCount: number;
  lastReceiverDevice?: string;
  events: TransferEvent[];
  fileDeleted: boolean;
}

interface PersistedState {
  users: StoredUser[];
  settings: SystemSettings;
  auditLogs: AuditLogEntry[];
}

const DEFAULT_SETTINGS: SystemSettings = {
  maxFileSizeMb: 50,
  defaultTtlMinutes: 60,
  allowPublicUploads: true,
  requireAuthForUpload: false,
  allowGuestDemo: true,
  maintenanceNotice: '',
};

const users = new Map<string, StoredUser>();
const sessions = new Map<string, StoredSession>();
const transfers = new Map<string, StoredTransfer>();
const roomSockets = new Map<string, Set<WebSocket>>();
let settings: SystemSettings = { ...DEFAULT_SETTINGS };
let auditLogs: AuditLogEntry[] = [];

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function safeCompareStrings(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function loadStateFromDisk(): void {
  try {
    if (!fs.existsSync(STORE_PATH)) return;
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (Array.isArray(parsed.users)) {
      for (const u of parsed.users) {
        if (u && typeof u.id === 'string' && typeof u.email === 'string') {
          users.set(u.id, u);
        }
      }
    }
    if (parsed.settings && typeof parsed.settings === 'object') {
      const merged = {
        ...DEFAULT_SETTINGS,
        ...parsed.settings,
      };
      const rawTtl = Number(merged.defaultTtlMinutes);
      if (rawTtl === 10 || rawTtl === 60 || rawTtl === 1440) {
        merged.defaultTtlMinutes = rawTtl;
      } else if (rawTtl === 15) {
        merged.defaultTtlMinutes = 10;
      } else {
        merged.defaultTtlMinutes = 60;
      }
      settings = merged;
    }
    if (Array.isArray(parsed.auditLogs)) {
      auditLogs = parsed.auditLogs.slice(-200);
    }
  } catch {
    // Ignore corrupt store file and start clean
  }
}

function saveStateToDisk(): void {
  try {
    const payload: PersistedState = {
      users: Array.from(users.values()).filter((u) => u.role !== 'guest'),
      settings,
      auditLogs: auditLogs.slice(-200),
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 });
  } catch {
    // Best-effort persistence
  }
}

loadStateFromDisk();

function addAudit(
  category: AuditLogEntry['category'],
  action: string,
  actor: string,
  target?: string,
): void {
  auditLogs.push({
    id: crypto.randomBytes(6).toString('hex'),
    timestamp: Date.now(),
    category,
    action,
    actor: actor.slice(0, 80),
    target: target ? target.slice(0, 120) : undefined,
  });
  if (auditLogs.length > 200) {
    auditLogs = auditLogs.slice(-200);
  }
  saveStateToDisk();
}

const DEFAULT_OWNER_EMAIL = 'saad@gmail.com';

function getConfiguredAdminEmail(): string {
  return (process.env.ADMIN_EMAIL || DEFAULT_OWNER_EMAIL).trim().toLowerCase();
}

function getEnvAdminConfig(): { email: string; passcode: string } | null {
  const passcode = (process.env.ADMIN_PASSCODE || '').trim();
  if (!passcode) return null;
  const email = getConfiguredAdminEmail();
  return { email, passcode };
}

function hasClaimedAdmin(): boolean {
  for (const u of users.values()) {
    if (u.role === 'admin' && u.passwordHash) return true;
  }
  return false;
}

function isAdminConfigured(): boolean {
  return Boolean(getEnvAdminConfig()) || hasClaimedAdmin();
}

function toPublicUser(u: StoredUser): AuthUser {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    status: u.status,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
    transfersCount: u.transfersCount,
  };
}

function createSession(userId: string): string {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  sessions.set(tokenHash, {
    tokenHash,
    userId,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

function revokeUserSessions(userId: string): void {
  for (const [k, s] of sessions.entries()) {
    if (s.userId === userId) {
      sessions.delete(k);
    }
  }
}

function getAuthenticatedUser(req: Request): { user: StoredUser; tokenHash: string } | null {
  const authHeader = req.header('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const tokenHash = hashToken(token);
  const sess = sessions.get(tokenHash);
  if (!sess) return null;
  if (Date.now() >= sess.expiresAt) {
    sessions.delete(tokenHash);
    return null;
  }
  const user = users.get(sess.userId);
  if (!user || user.status === 'suspended') {
    sessions.delete(tokenHash);
    return null;
  }
  return { user, tokenHash };
}

function findUserByEmail(email: string): StoredUser | undefined {
  const normalized = email.trim().toLowerCase();
  for (const u of users.values()) {
    if (u.email.toLowerCase() === normalized) return u;
  }
  return undefined;
}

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

function sanitizeText(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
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
    protected: Boolean(record.pinHash),
    encrypted: Boolean(record.encrypted),
    bundleCount: record.bundleCount,
    bundleFiles: record.bundleFiles,
    senderDevice: record.senderDevice,
    status: record.status,
    downloadCount: record.downloadCount,
    scanCount: record.scanCount,
    lastReceiverDevice: record.lastReceiverDevice,
    previewable: !record.encrypted && SAFE_PREVIEW_MIMES.has(record.mimeType),
    events: record.events.slice(-20),
  };
}

function isValidUnlockToken(record: StoredTransfer, req: Request): boolean {
  if (!record.pinHash) return true;
  const now = Date.now();
  for (const [k, exp] of record.unlockTokens.entries()) {
    if (now >= exp) record.unlockTokens.delete(k);
  }
  const headerToken = (req.header('X-Unlock-Token') || '').trim();
  const queryToken = typeof req.query.unlockToken === 'string' ? req.query.unlockToken.trim() : '';
  const token = headerToken || queryToken;
  if (!token) return false;
  const tokenHash = hashToken(token);
  const exp = record.unlockTokens.get(tokenHash);
  if (!exp || now >= exp) {
    record.unlockTokens.delete(tokenHash);
    return false;
  }
  return true;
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
  record.status = 'expired';
  record.unlockTokens.clear();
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

// Periodic cleanup of expired transfers and sessions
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
  for (const [tokenHash, sess] of sessions.entries()) {
    if (now >= sess.expiresAt) {
      sessions.delete(tokenHash);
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
    fileSize: HARD_MAX_FILE_SIZE_BYTES,
    files: MAX_BUNDLE_FILES,
  },
});

function decodeOriginalFilename(raw: string | undefined): string {
  let name = raw || 'file';
  try {
    const latin1Buf = Buffer.from(name, 'latin1');
    const utf8Decoded = latin1Buf.toString('utf8');
    if (!utf8Decoded.includes('\uFFFD')) {
      name = utf8Decoded;
    }
  } catch {
    // Keep original
  }
  return sanitizeDisplayFileName(name);
}

function makeUniqueEntryName(rawName: string, usedNames: Set<string>): string {
  const safeBase = sanitizeDisplayFileName(rawName).replace(/\.\./g, '_');
  if (!usedNames.has(safeBase.toLowerCase())) {
    usedNames.add(safeBase.toLowerCase());
    return safeBase;
  }
  const dotIdx = safeBase.lastIndexOf('.');
  const stem = dotIdx > 0 ? safeBase.slice(0, dotIdx) : safeBase;
  const ext = dotIdx > 0 ? safeBase.slice(dotIdx) : '';
  let counter = 2;
  while (counter < 1000) {
    const candidate = `${stem} (${counter})${ext}`.slice(0, 180);
    if (!usedNames.has(candidate.toLowerCase())) {
      usedNames.add(candidate.toLowerCase());
      return candidate;
    }
    counter += 1;
  }
  const fallback = `${stem}-${crypto.randomBytes(3).toString('hex')}${ext}`.slice(0, 180);
  usedNames.add(fallback.toLowerCase());
  return fallback;
}

function createZipBundle(
  entries: { filePath: string; entryName: string }[],
  destPath: string,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(destPath);
    const archive = new ZipArchive({ zlib: { level: 6 } });

    output.on('close', () => {
      resolve(archive.pointer());
    });
    output.on('error', (err) => {
      archive.destroy();
      reject(err);
    });
    archive.on('error', (err) => {
      output.destroy();
      reject(err);
    });

    archive.pipe(output);
    for (const item of entries) {
      // Flat entry names only (no directories / no zip-slip)
      archive.file(item.filePath, { name: path.basename(item.entryName) });
    }
    archive.finalize().catch(reject);
  });
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));

app.use('/api', (_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// Middleware helpers
function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const auth = getAuthenticatedUser(req);
  if (!auth) {
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return;
  }
  res.locals.authUser = auth.user;
  res.locals.tokenHash = auth.tokenHash;
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const auth = getAuthenticatedUser(req);
  if (!auth) {
    res.status(401).json({ error: 'UNAUTHORIZED' });
    return;
  }
  if (auth.user.role !== 'admin') {
    res.status(403).json({ error: 'FORBIDDEN' });
    return;
  }
  res.locals.authUser = auth.user;
  res.locals.tokenHash = auth.tokenHash;
  next();
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// AUTH ROUTES (Demo user accounts + one-time first-run Admin claim)
// ---------------------------------------------------------------------------

app.get('/api/auth/status', (_req, res) => {
  res.json({
    adminConfigured: isAdminConfigured(),
    settings,
  });
});

// Detect email classification live for the unified Sign In popup
app.get('/api/auth/check-email', (req: Request, res: Response) => {
  const rawEmail = typeof req.query.email === 'string' ? req.query.email : '';
  const email = sanitizeText(rawEmail, '', 120).toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    res.json({ status: 'invalid', needsPasswordSetup: false });
    return;
  }

  const configuredAdminEmail = getConfiguredAdminEmail();
  const envAdmin = getEnvAdminConfig();
  const existing = findUserByEmail(email);

  if (email === configuredAdminEmail || existing?.role === 'admin') {
    const hasEnvPass = Boolean(envAdmin && envAdmin.email === email);
    const hasStoredHash = Boolean(existing && existing.passwordHash);
    res.json({
      status: 'admin',
      needsPasswordSetup: !hasEnvPass && !hasStoredHash,
      name: existing?.name,
    });
    return;
  }

  if (existing && existing.role !== 'guest') {
    res.json({
      status: 'verified',
      needsPasswordSetup: false,
      name: existing.name,
    });
    return;
  }

  res.json({
    status: 'new',
    needsPasswordSetup: false,
  });
});

app.get('/api/auth/me', requireAuth, (_req, res) => {
  const user = res.locals.authUser as StoredUser;
  res.json({ user: toPublicUser(user) });
});

app.patch('/api/auth/profile', requireAuth, (req: Request, res: Response) => {
  const user = res.locals.authUser as StoredUser;
  const nextName = sanitizeText(req.body?.name, '', 60);
  if (!nextName || nextName.length < 2) {
    res.status(400).json({ error: 'INVALID_NAME' });
    return;
  }
  const prevName = user.name;
  user.name = nextName;
  saveStateToDisk();
  addAudit('auth', 'Updated display name', user.email, `${prevName} -> ${nextName}`);
  res.json({ user: toPublicUser(user) });
});

// One-time atomic password claim for the recognized admin email (locks once set or when ADMIN_PASSCODE is configured)
app.post('/api/auth/admin-setup', (req: Request, res: Response) => {
  const name = sanitizeText(req.body?.name, 'Administrator', 60);
  const email = sanitizeText(req.body?.email, '', 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!EMAIL_REGEX.test(email)) {
    res.status(400).json({ error: 'INVALID_EMAIL' });
    return;
  }

  if (email !== getConfiguredAdminEmail()) {
    res.status(403).json({ error: 'NOT_ADMIN_EMAIL' });
    return;
  }

  if (getEnvAdminConfig() || findUserByEmail(email)?.passwordHash) {
    res.status(409).json({ error: 'ADMIN_ALREADY_CONFIGURED' });
    return;
  }

  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'WEAK_PASSWORD' });
    return;
  }

  const now = Date.now();
  const existing = findUserByEmail(email);
  let admin: StoredUser;
  if (existing) {
    existing.role = 'admin';
    existing.status = 'active';
    existing.name = name || existing.name;
    existing.passwordHash = hashPassword(password);
    existing.lastLoginAt = now;
    admin = existing;
  } else {
    admin = {
      id: crypto.randomUUID(),
      name,
      email,
      role: 'admin',
      status: 'active',
      passwordHash: hashPassword(password),
      createdAt: now,
      lastLoginAt: now,
      transfersCount: 0,
    };
    users.set(admin.id, admin);
  }
  const token = createSession(admin.id);
  addAudit('admin', 'Admin password initialized via Sign In popup', admin.email);
  res.status(201).json({ user: toPublicUser(admin), token });
});

// Register a demo user account
app.post('/api/auth/register', (req: Request, res: Response) => {
  const name = sanitizeText(req.body?.name, '', 60);
  const email = sanitizeText(req.body?.email, '', 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!name || name.length < 2) {
    res.status(400).json({ error: 'INVALID_NAME' });
    return;
  }
  if (!EMAIL_REGEX.test(email)) {
    res.status(400).json({ error: 'INVALID_EMAIL' });
    return;
  }
  if (password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'WEAK_PASSWORD' });
    return;
  }

  if (findUserByEmail(email) || email === getConfiguredAdminEmail()) {
    res.status(409).json({ error: 'EMAIL_EXISTS' });
    return;
  }

  const now = Date.now();
  const user: StoredUser = {
    id: crypto.randomUUID(),
    name,
    email,
    role: 'user',
    status: 'active',
    passwordHash: hashPassword(password),
    createdAt: now,
    lastLoginAt: now,
    transfersCount: 0,
  };
  users.set(user.id, user);
  const token = createSession(user.id);
  addAudit('auth', 'Demo user registered', user.email);
  res.status(201).json({ user: toPublicUser(user), token });
});

// Sign in (handles env-configured admin OR stored user/admin accounts)
app.post('/api/auth/login', (req: Request, res: Response) => {
  const email = sanitizeText(req.body?.email, '', 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'INVALID_CREDENTIALS' });
    return;
  }

  // Env-configured admin passcode always takes precedence
  const envAdmin = getEnvAdminConfig();
  if (envAdmin && email === envAdmin.email && safeCompareStrings(password, envAdmin.passcode)) {
    let admin = findUserByEmail(envAdmin.email);
    const now = Date.now();
    if (!admin) {
      admin = {
        id: 'env-admin',
        name: 'Administrator',
        email: envAdmin.email,
        role: 'admin',
        status: 'active',
        passwordHash: '',
        createdAt: now,
        lastLoginAt: now,
        transfersCount: 0,
      };
      users.set(admin.id, admin);
    } else {
      admin.role = 'admin';
      admin.status = 'active';
      admin.lastLoginAt = now;
    }
    const token = createSession(admin.id);
    addAudit('auth', 'Admin signed in via environment passcode', admin.email);
    res.json({ user: toPublicUser(admin), token });
    return;
  }

  const user = findUserByEmail(email);
  if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'INVALID_CREDENTIALS' });
    return;
  }
  if (user.status === 'suspended') {
    res.status(403).json({ error: 'ACCOUNT_SUSPENDED' });
    return;
  }

  user.lastLoginAt = Date.now();
  const token = createSession(user.id);
  addAudit('auth', `${user.role === 'admin' ? 'Admin' : 'User'} signed in`, user.email);
  res.json({ user: toPublicUser(user), token });
});

// Ephemeral non-admin demo guest session (no hardcoded secrets)
app.post('/api/auth/demo-guest', (_req, res) => {
  if (!settings.allowGuestDemo) {
    res.status(403).json({ error: 'GUEST_DISABLED' });
    return;
  }

  const tag = crypto.randomBytes(2).toString('hex').toUpperCase();
  const now = Date.now();
  const guest: StoredUser = {
    id: `guest-${crypto.randomUUID()}`,
    name: `Demo User ${tag}`,
    email: `guest-${tag.toLowerCase()}@demo.local`,
    role: 'guest',
    status: 'active',
    passwordHash: '',
    createdAt: now,
    lastLoginAt: now,
    transfersCount: 0,
  };
  users.set(guest.id, guest);
  const token = createSession(guest.id);
  addAudit('auth', 'Demo guest session started', guest.email);
  res.status(201).json({ user: toPublicUser(guest), token });
});

app.post('/api/auth/logout', requireAuth, (_req, res) => {
  const tokenHash = res.locals.tokenHash as string;
  const user = res.locals.authUser as StoredUser;
  sessions.delete(tokenHash);
  addAudit('auth', 'Signed out', user.email);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// ADMIN ROUTES (requireAuth + role === 'admin')
// ---------------------------------------------------------------------------

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const now = Date.now();
  let activeTransfers = 0;
  let completedTransfers = 0;
  let totalDownloads = 0;
  let totalScans = 0;
  let activeStorageBytes = 0;

  const buckets = new Map<string, { count: number; bytes: number }>();
  const bumpBucket = (label: string, size: number) => {
    const existing = buckets.get(label) || { count: 0, bytes: 0 };
    existing.count += 1;
    existing.bytes += size;
    buckets.set(label, existing);
  };

  for (const record of transfers.values()) {
    if (isExpired(record) && record.status !== 'expired' && record.status !== 'deleted') {
      expireRecord(record);
    }
    if (!record.fileDeleted && record.status !== 'expired' && record.status !== 'deleted') {
      activeTransfers += 1;
      activeStorageBytes += record.size;
    }
    if (record.status === 'completed' || record.downloadCount > 0) {
      completedTransfers += 1;
    }
    totalDownloads += record.downloadCount;
    totalScans += record.scanCount;

    if (record.mimeType === 'application/pdf') bumpBucket('PDF', record.size);
    else if (record.mimeType.startsWith('image/')) bumpBucket('Images', record.size);
    else if (record.mimeType.startsWith('video/')) bumpBucket('Video', record.size);
    else if (record.mimeType.includes('zip') || record.mimeType.includes('tar')) bumpBucket('Archives', record.size);
    else bumpBucket('Other', record.size);
  }

  let activeSessions = 0;
  for (const sess of sessions.values()) {
    if (now < sess.expiresAt) activeSessions += 1;
  }

  const allUsers = Array.from(users.values());
  const overview: AdminOverview = {
    totalTransfers: transfers.size,
    activeTransfers,
    completedTransfers,
    totalDownloads,
    totalScans,
    activeStorageBytes,
    totalUsers: allUsers.length,
    activeUsers: allUsers.filter((u) => u.status === 'active').length,
    activeSessions,
    typeBreakdown: Array.from(buckets.entries()).map(([label, v]) => ({
      label,
      count: v.count,
      bytes: v.bytes,
    })),
    settings,
  };

  res.json({ overview });
});

app.get('/api/admin/transfers', requireAdmin, (_req, res) => {
  const list = Array.from(transfers.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((r) => {
      if (isExpired(r) && r.status !== 'expired' && r.status !== 'deleted') {
        expireRecord(r);
      }
      return toPublicTransfer(r);
    });
  res.json({ transfers: list });
});

app.delete('/api/admin/transfers/:code', requireAdmin, (_req, res) => {
  const admin = res.locals.authUser as StoredUser;
  const code = normalizeCode(_req.params.code || '');
  if (!code) {
    res.status(400).json({ error: 'INVALID_CODE' });
    return;
  }
  const record = transfers.get(code);
  if (!record) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }

  if (!record.fileDeleted) {
    safeUnlink(record.storedFileName);
    record.fileDeleted = true;
  }
  record.status = 'deleted';
  record.unlockTokens.clear();
  pushEvent(record, 'deleted', 'Admin');
  broadcastTransfer(code, {
    type: 'transfer:updated',
    transfer: toPublicTransfer(record),
  });
  addAudit('admin', 'Force-deleted transfer', admin.email, `${code} (${record.fileName})`);
  res.json({ ok: true, transfer: toPublicTransfer(record) });
});

app.post('/api/admin/transfers/:code/extend', requireAdmin, (req, res) => {
  const admin = res.locals.authUser as StoredUser;
  const code = normalizeCode(req.params.code || '');
  if (!code) {
    res.status(400).json({ error: 'INVALID_CODE' });
    return;
  }
  const record = transfers.get(code);
  if (!record || record.fileDeleted || record.status === 'deleted') {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  const base = Math.max(Date.now(), record.expiresAt);
  record.expiresAt = base + 30 * 60 * 1000;
  if (record.status === 'expired') {
    record.status = 'active';
  }
  broadcastTransfer(code, {
    type: 'transfer:updated',
    transfer: toPublicTransfer(record),
  });
  addAudit('admin', 'Extended transfer expiry (+30m)', admin.email, code);
  res.json({ ok: true, transfer: toPublicTransfer(record) });
});

app.post('/api/admin/transfers/purge-expired', requireAdmin, (_req, res) => {
  const admin = res.locals.authUser as StoredUser;
  let removed = 0;
  for (const [code, record] of transfers.entries()) {
    if (isExpired(record) || record.status === 'expired' || record.status === 'deleted') {
      if (!record.fileDeleted) {
        safeUnlink(record.storedFileName);
        record.fileDeleted = true;
      }
      transfers.delete(code);
      roomSockets.delete(code);
      removed += 1;
    }
  }
  addAudit('admin', `Purged ${removed} expired/deleted transfers`, admin.email);
  res.json({ ok: true, removed });
});

app.get('/api/admin/users', requireAdmin, (_req, res) => {
  const list = Array.from(users.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(toPublicUser);
  res.json({ users: list });
});

app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
  const admin = res.locals.authUser as StoredUser;
  const targetId = req.params.id;
  const target = users.get(targetId);
  if (!target) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }

  const nextRole = req.body?.role;
  const nextStatus = req.body?.status;

  if (nextRole !== undefined) {
    if (nextRole !== 'admin' && nextRole !== 'user') {
      res.status(400).json({ error: 'INVALID_ROLE' });
      return;
    }
    if (target.id === admin.id && nextRole !== 'admin') {
      res.status(400).json({ error: 'CANNOT_DEMOTE_SELF' });
      return;
    }
    target.role = nextRole;
    addAudit('admin', `Changed role to ${nextRole}`, admin.email, target.email);
  }

  if (nextStatus !== undefined) {
    if (nextStatus !== 'active' && nextStatus !== 'suspended') {
      res.status(400).json({ error: 'INVALID_STATUS' });
      return;
    }
    if (target.id === admin.id && nextStatus === 'suspended') {
      res.status(400).json({ error: 'CANNOT_SUSPEND_SELF' });
      return;
    }
    target.status = nextStatus;
    if (nextStatus === 'suspended') {
      revokeUserSessions(target.id);
    }
    addAudit('admin', `Set account status to ${nextStatus}`, admin.email, target.email);
  }

  saveStateToDisk();
  res.json({ user: toPublicUser(target) });
});

app.delete('/api/admin/users/:id', requireAdmin, (req, res) => {
  const admin = res.locals.authUser as StoredUser;
  const targetId = req.params.id;
  const target = users.get(targetId);
  if (!target) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }
  if (target.id === admin.id) {
    res.status(400).json({ error: 'CANNOT_DELETE_SELF' });
    return;
  }
  revokeUserSessions(target.id);
  users.delete(target.id);
  addAudit('admin', 'Deleted user account', admin.email, target.email);
  res.json({ ok: true });
});

app.get('/api/admin/settings', requireAdmin, (_req, res) => {
  res.json({ settings });
});

app.patch('/api/admin/settings', requireAdmin, (req, res) => {
  const admin = res.locals.authUser as StoredUser;
  const body = req.body || {};

  if (body.maxFileSizeMb !== undefined) {
    const allowed = new Set([10, 25, 50, 100]);
    const val = Number(body.maxFileSizeMb);
    if (allowed.has(val)) settings.maxFileSizeMb = val;
  }
  if (body.defaultTtlMinutes !== undefined) {
    const val = Number(body.defaultTtlMinutes);
    if (val === 10 || val === 60 || val === 1440) settings.defaultTtlMinutes = val;
  }
  if (typeof body.allowPublicUploads === 'boolean') {
    settings.allowPublicUploads = body.allowPublicUploads;
  }
  if (typeof body.requireAuthForUpload === 'boolean') {
    settings.requireAuthForUpload = body.requireAuthForUpload;
  }
  if (typeof body.allowGuestDemo === 'boolean') {
    settings.allowGuestDemo = body.allowGuestDemo;
  }
  if (typeof body.maintenanceNotice === 'string') {
    settings.maintenanceNotice = sanitizeText(body.maintenanceNotice, '', 160);
  }

  addAudit('system', 'Updated system settings', admin.email);
  res.json({ settings });
});

app.get('/api/admin/audit', requireAdmin, (_req, res) => {
  res.json({ logs: [...auditLogs].reverse() });
});

// ---------------------------------------------------------------------------
// TRANSFER ROUTES (respects live admin settings)
// ---------------------------------------------------------------------------

app.post('/api/transfers', (req: Request, res: Response) => {
  const auth = getAuthenticatedUser(req);

  if (!settings.allowPublicUploads && auth?.user.role !== 'admin') {
    res.status(403).json({ error: 'UPLOADS_PAUSED' });
    return;
  }
  if (settings.requireAuthForUpload && !auth) {
    res.status(401).json({ error: 'AUTH_REQUIRED_FOR_UPLOAD' });
    return;
  }

  const uploadFields = upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'files', maxCount: MAX_BUNDLE_FILES },
  ]);

  uploadFields(req, res, async (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'FILE_TOO_LARGE', maxMb: settings.maxFileSizeMb });
        return;
      }
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
        res.status(400).json({ error: 'TOO_MANY_FILES', maxFiles: MAX_BUNDLE_FILES });
        return;
      }
      res.status(400).json({ error: 'UPLOAD_ERROR' });
      return;
    }
    if (err) {
      res.status(500).json({ error: 'UPLOAD_FAILED' });
      return;
    }

    const fileMap = (req.files || {}) as Record<string, Express.Multer.File[]>;
    const uploadedFiles: Express.Multer.File[] = [
      ...(Array.isArray(fileMap.file) ? fileMap.file : []),
      ...(Array.isArray(fileMap.files) ? fileMap.files : []),
    ];

    const cleanupAll = (filesToRemove: Express.Multer.File[]) => {
      for (const f of filesToRemove) {
        safeUnlink(f.filename);
      }
    };

    if (uploadedFiles.length === 0) {
      res.status(400).json({ error: 'NO_FILE' });
      return;
    }

    if (uploadedFiles.length > MAX_BUNDLE_FILES) {
      cleanupAll(uploadedFiles);
      res.status(400).json({ error: 'TOO_MANY_FILES', maxFiles: MAX_BUNDLE_FILES });
      return;
    }

    const maxBytes = settings.maxFileSizeMb * 1024 * 1024;
    const totalInputBytes = uploadedFiles.reduce((acc, f) => acc + f.size, 0);
    if (totalInputBytes > maxBytes) {
      cleanupAll(uploadedFiles);
      res.status(413).json({ error: 'FILE_TOO_LARGE', maxMb: settings.maxFileSizeMb });
      return;
    }

    const ttlRaw = Number(req.body?.ttlMinutes);
    const allowedTtls = new Set([10, 60, 1440]);
    const oneTime = req.body?.oneTime === 'true' || req.body?.oneTime === '1';
    const ttlMinutes = allowedTtls.has(ttlRaw)
      ? ttlRaw
      : oneTime
        ? 1440
        : settings.defaultTtlMinutes;
    const isEncrypted = req.body?.encrypted === 'true' || req.body?.encrypted === '1';
    const rawPin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    let pinHash: string | undefined;
    if (rawPin.length > 0) {
      if (!PIN_REGEX.test(rawPin)) {
        cleanupAll(uploadedFiles);
        res.status(400).json({ error: 'INVALID_PIN' });
        return;
      }
      pinHash = hashPassword(rawPin);
    }

    const senderDevice = sanitizeText(req.body?.senderDevice, 'Unknown device', 48);
    const now = Date.now();
    const code = generateCode();
    const deleteToken = crypto.randomBytes(24).toString('base64url');

    let finalFileName: string;
    let finalMimeType: string;
    let finalSize: number;
    let finalStoredFileName: string;
    let bundleCount: number | undefined;
    let bundleFiles: string[] | undefined;

    if (uploadedFiles.length === 1) {
      const single = uploadedFiles[0];
      if (isEncrypted) {
        finalFileName = `encrypted-${code}.qrenc`;
        finalMimeType = 'application/octet-stream';
      } else {
        finalFileName = decodeOriginalFilename(single.originalname);
        finalMimeType =
          typeof single.mimetype === 'string' && single.mimetype.length > 0 && single.mimetype.length <= 120
            ? single.mimetype.toLowerCase()
            : 'application/octet-stream';
      }
      finalSize = single.size;
      finalStoredFileName = single.filename;
    } else {
      const zipStoredName = `${crypto.randomUUID()}.zip`;
      const zipPath = resolveStoredFile(zipStoredName);
      if (!zipPath) {
        cleanupAll(uploadedFiles);
        res.status(500).json({ error: 'UPLOAD_FAILED' });
        return;
      }

      const usedNames = new Set<string>();
      const entries: { filePath: string; entryName: string }[] = [];
      for (const f of uploadedFiles) {
        const srcPath = resolveStoredFile(f.filename);
        if (!srcPath) continue;
        const entryName = makeUniqueEntryName(decodeOriginalFilename(f.originalname), usedNames);
        entries.push({ filePath: srcPath, entryName });
      }

      try {
        finalSize = await createZipBundle(entries, zipPath);
      } catch {
        safeUnlink(zipStoredName);
        cleanupAll(uploadedFiles);
        res.status(500).json({ error: 'BUNDLE_FAILED' });
        return;
      } finally {
        cleanupAll(uploadedFiles);
      }

      const rawBundleName = sanitizeText(req.body?.bundleName, `QRDrop-Bundle-${code}`, 80)
        .replace(/\.zip$/i, '')
        .trim();
      finalFileName = sanitizeDisplayFileName(`${rawBundleName || `QRDrop-Bundle-${code}`}.zip`);
      finalMimeType = 'application/zip';
      finalStoredFileName = zipStoredName;
      bundleCount = entries.length;
      bundleFiles = entries.map((e) => e.entryName);
    }

    const record: StoredTransfer = {
      code,
      fileName: finalFileName,
      mimeType: finalMimeType,
      size: finalSize,
      storedFileName: finalStoredFileName,
      createdAt: now,
      expiresAt: now + ttlMinutes * 60 * 1000,
      oneTime,
      encrypted: isEncrypted && uploadedFiles.length === 1,
      bundleCount,
      bundleFiles,
      pinHash,
      pinFailedAttempts: 0,
      unlockTokens: new Map<string, number>(),
      senderDevice,
      ownerUserId: auth?.user.id,
      deleteToken,
      status: 'active',
      downloadCount: 0,
      activeDownloadCount: 0,
      scanCount: 0,
      events: [],
      fileDeleted: false,
    };

    if (auth?.user) {
      auth.user.transfersCount += 1;
      saveStateToDisk();
    }

    pushEvent(record, 'created', senderDevice);
    transfers.set(code, record);
    addAudit(
      'transfer',
      isEncrypted && uploadedFiles.length === 1
        ? 'Encrypted (E2EE) transfer uploaded'
        : bundleCount
          ? `ZIP bundle uploaded (${bundleCount} files)`
          : 'File uploaded',
      auth?.user.email || senderDevice,
      `${code} (${record.fileName})`,
    );

    res.status(201).json({
      transfer: toPublicTransfer(record),
      deleteToken,
    });
  });
});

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
    const device = sanitizeText(req.query.device, 'Unknown device', 48);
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
    addAudit('transfer', 'QR scanned', device, code);
  }

  res.json({ transfer: toPublicTransfer(record) });
});

app.post('/api/transfers/:code/unlock', (req: Request, res: Response) => {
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

  if (!record.pinHash) {
    res.json({ unlocked: true, unlockToken: null });
    return;
  }

  if (record.pinFailedAttempts >= MAX_PIN_TOTAL_ATTEMPTS) {
    res.status(423).json({ error: 'PIN_LOCKED' });
    return;
  }

  const now = Date.now();
  if (record.pinLockedUntil && now < record.pinLockedUntil) {
    res.status(429).json({
      error: 'PIN_COOLDOWN',
      retryAfterSeconds: Math.ceil((record.pinLockedUntil - now) / 1000),
    });
    return;
  }

  const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
  if (!PIN_REGEX.test(pin)) {
    res.status(400).json({ error: 'INVALID_PIN_FORMAT' });
    return;
  }

  if (!verifyPassword(pin, record.pinHash)) {
    record.pinFailedAttempts += 1;
    if (record.pinFailedAttempts >= MAX_PIN_TOTAL_ATTEMPTS) {
      addAudit('transfer', 'PIN locked after max failed attempts', 'Receiver', code);
      res.status(423).json({ error: 'PIN_LOCKED' });
      return;
    }
    if (record.pinFailedAttempts % 5 === 0) {
      const cooldownMs = record.pinFailedAttempts >= 10 ? 5 * 60 * 1000 : 60 * 1000;
      record.pinLockedUntil = now + cooldownMs;
      res.status(429).json({
        error: 'PIN_COOLDOWN',
        retryAfterSeconds: Math.ceil(cooldownMs / 1000),
      });
      return;
    }
    const nextLockBoundary = Math.ceil(record.pinFailedAttempts / 5) * 5;
    res.status(401).json({
      error: 'INVALID_PIN',
      remainingAttempts: Math.max(0, nextLockBoundary - record.pinFailedAttempts),
    });
    return;
  }

  record.pinFailedAttempts = 0;
  record.pinLockedUntil = undefined;

  const unlockToken = crypto.randomBytes(24).toString('base64url');
  const tokenExp = Math.min(now + UNLOCK_TOKEN_TTL_MS, record.expiresAt);
  record.unlockTokens.set(hashToken(unlockToken), tokenExp);

  const device = sanitizeText(req.body?.device, 'Unknown device', 48);
  pushEvent(record, 'unlocked', device);
  broadcastTransfer(code, {
    type: 'transfer:updated',
    transfer: toPublicTransfer(record),
  });
  addAudit('transfer', 'PIN unlocked', device, code);

  res.json({ unlocked: true, unlockToken });
});

app.get('/api/transfers/:code/preview', (req: Request, res: Response) => {
  const code = normalizeCode(req.params.code || '');
  if (!code) {
    res.status(400).json({ error: 'INVALID_CODE' });
    return;
  }

  const record = transfers.get(code);
  if (!record || isExpired(record) || record.fileDeleted || record.status === 'deleted' || (record.oneTime && record.downloadCount >= 1)) {
    res.status(404).json({ error: 'NOT_FOUND' });
    return;
  }

  if (!isValidUnlockToken(record, req)) {
    res.status(401).json({ error: 'PIN_REQUIRED' });
    return;
  }

  if (record.encrypted || !SAFE_PREVIEW_MIMES.has(record.mimeType)) {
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
  res.setHeader('Referrer-Policy', 'no-referrer');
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

  if (record.fileDeleted || record.status === 'deleted' || (record.oneTime && record.downloadCount >= 1)) {
    res.status(410).json({ error: 'DELETED' });
    return;
  }

  if (record.oneTime && record.activeDownloadCount >= 1) {
    res.status(409).json({ error: 'DOWNLOAD_IN_PROGRESS' });
    return;
  }

  if (!isValidUnlockToken(record, req)) {
    res.status(401).json({ error: 'PIN_REQUIRED' });
    return;
  }

  const filePath = resolveStoredFile(record.storedFileName);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'FILE_MISSING' });
    return;
  }

  const device = sanitizeText(req.query.device, 'Unknown device', 48);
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
  let released = false;
  record.activeDownloadCount += 1;
  const releaseActiveDownload = () => {
    if (!released) {
      released = true;
      record.activeDownloadCount = Math.max(0, record.activeDownloadCount - 1);
    }
  };
  const stream = fs.createReadStream(filePath);

  stream.on('error', () => {
    releaseActiveDownload();
    if (!res.headersSent) {
      res.status(500).json({ error: 'STREAM_ERROR' });
    }
  });

  res.on('finish', () => {
    streamFinished = true;
    releaseActiveDownload();
    record.downloadCount += 1;
    record.status = 'completed';
    pushEvent(record, 'completed', device);
    addAudit('transfer', 'File downloaded', device, `${code} (${record.fileName})`);

    if (record.oneTime) {
      if (!record.fileDeleted) {
        safeUnlink(record.storedFileName);
        record.fileDeleted = true;
      }
      record.status = 'deleted';
      record.unlockTokens.clear();
      pushEvent(record, 'deleted');
      addAudit('transfer', 'One-time transfer self-destructed', device, code);
    }

    broadcastTransfer(code, {
      type: 'transfer:updated',
      transfer: toPublicTransfer(record),
    });
  });

  res.on('close', () => {
    releaseActiveDownload();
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
  if (!safeCompareStrings(provided, record.deleteToken)) {
    res.status(403).json({ error: 'FORBIDDEN' });
    return;
  }

  if (!record.fileDeleted) {
    safeUnlink(record.storedFileName);
    record.fileDeleted = true;
  }

  record.status = 'deleted';
  record.unlockTokens.clear();
  pushEvent(record, 'deleted');
  broadcastTransfer(code, {
    type: 'transfer:updated',
    transfer: toPublicTransfer(record),
  });
  addAudit('transfer', 'Sender deleted transfer', record.senderDevice, code);

  res.json({ ok: true, transfer: toPublicTransfer(record) });
});

app.use('/api', (_err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  res.status(500).json({ error: 'SERVER_ERROR' });
});

async function startServer() {
  const httpServer = http.createServer(app);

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
