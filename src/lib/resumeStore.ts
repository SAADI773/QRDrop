export interface ResumeDownloadMeta {
  code: string;
  sessionId: string;
  fileName: string;
  mimeType: string;
  totalSize: number;
  receivedBytes: number;
  encrypted: boolean;
  updatedAt: number;
}

export interface ResumeDownloadRecord extends ResumeDownloadMeta {
  chunks: ArrayBuffer[];
}

const DB_NAME = 'qrdrop-resume-v1';
const DB_VERSION = 1;
const STORE_NAME = 'downloads';
const MAX_STALE_MS = 24 * 60 * 60 * 1000;

function isIndexedDbAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'code' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IDB_OPEN_FAILED'));
  });
}

export async function loadResumeState(code: string): Promise<ResumeDownloadRecord | null> {
  if (!isIndexedDbAvailable() || !code) return null;
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    const record = await new Promise<ResumeDownloadRecord | undefined>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(code.toUpperCase());
      req.onsuccess = () => resolve(req.result as ResumeDownloadRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    if (!record) return null;
    if (Date.now() - record.updatedAt > MAX_STALE_MS) {
      await clearResumeState(code);
      return null;
    }
    if (!Array.isArray(record.chunks) || record.receivedBytes <= 0) {
      return null;
    }
    return record;
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function saveResumeRecord(record: ResumeDownloadRecord): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        ...record,
        code: record.code.toUpperCase(),
        updatedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Best-effort persistence; download still continues in memory
  } finally {
    db?.close();
  }
}

export async function clearResumeState(code: string): Promise<void> {
  if (!isIndexedDbAvailable() || !code) return;
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(code.toUpperCase());
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore cleanup errors
  } finally {
    db?.close();
  }
}

export function assembleChunks(chunks: ArrayBuffer[], expectedBytes?: number): Uint8Array {
  const total = chunks.reduce((sum, buf) => sum + buf.byteLength, 0);
  const length = expectedBytes && expectedBytes < total ? expectedBytes : total;
  const out = new Uint8Array(length);
  let offset = 0;
  for (const buf of chunks) {
    if (offset >= length) break;
    const view = new Uint8Array(buf);
    const copyLen = Math.min(view.byteLength, length - offset);
    out.set(view.subarray(0, copyLen), offset);
    offset += copyLen;
  }
  return out;
}
