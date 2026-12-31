import { deflate, inflate } from 'pako';

export const AIRGAP_MAGIC = 'QRA1';
export const AIRGAP_MAX_COMPRESSED_BYTES = 3072; // ~3 KB compressed ceiling
export const AIRGAP_CHUNK_CHARS = 220; // Keeps QR matrix version low & fast for mobile cameras
const PBKDF2_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const MAGIC_BYTES = new Uint8Array([0x51, 0x52, 0x41, 0x31]); // "QRA1"

export interface AirGapMeta {
  name: string;
  mimeType: string;
}

export interface AirGapPackage {
  sessionId: string;
  frames: string[];
  originalBytes: number;
  compressedBytes: number;
  encryptedBytes: number;
  meta: AirGapMeta;
}

export interface ParsedAirGapFrame {
  sessionId: string;
  index: number; // 1-based
  total: number;
  checksum: string;
  data: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Lightweight 16-bit CRC-CCITT hex digest per frame so bad QR camera reads
 * are discarded immediately without corrupting the reassembly buffer.
 */
function crc16Hex(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if (crc & 0x8000) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).padStart(4, '0');
}

function randomSessionId(): string {
  const buf = new Uint8Array(3);
  window.crypto.getRandomValues(buf);
  return Array.from(buf)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveKeyFromPin(pin: string, salt: Uint8Array, usage: KeyUsage[]): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(pin),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  );
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usage,
  );
}

export function isAirGapSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.crypto !== 'undefined' &&
    typeof window.crypto.subtle !== 'undefined' &&
    typeof window.crypto.getRandomValues === 'function'
  );
}

/**
 * Estimates whether a file fits inside the zero-server animated QR ceiling
 * after pako deflate compression (including metadata header).
 */
export async function compressForAirGap(file: File): Promise<{
  compressed: Uint8Array;
  originalBytes: number;
  fitsLimit: boolean;
}> {
  const raw = new Uint8Array(await file.arrayBuffer());
  const metaJson = new TextEncoder().encode(
    JSON.stringify({
      n: file.name.slice(0, 120),
      m: (file.type || 'application/octet-stream').toLowerCase().slice(0, 80),
    }),
  );
  const inner = new Uint8Array(2 + metaJson.byteLength + raw.byteLength);
  const dv = new DataView(inner.buffer);
  dv.setUint16(0, metaJson.byteLength, false);
  inner.set(metaJson, 2);
  inner.set(raw, 2 + metaJson.byteLength);

  const compressed = deflate(inner, { level: 9 });
  return {
    compressed,
    originalBytes: raw.byteLength,
    fitsLimit: compressed.byteLength <= AIRGAP_MAX_COMPRESSED_BYTES,
  };
}

/**
 * Compresses (pako) -> encrypts (AES-256-GCM with PBKDF2 key derived from PIN)
 * -> chunks into animated QR frame strings. Zero server calls.
 */
export async function buildAirGapPackage(file: File, pin: string): Promise<AirGapPackage> {
  if (!isAirGapSupported()) {
    throw new Error('WEB_CRYPTO_UNAVAILABLE');
  }
  if (!/^\d{4,6}$/.test(pin)) {
    throw new Error('INVALID_PIN');
  }

  const { compressed, originalBytes, fitsLimit } = await compressForAirGap(file);
  if (!fitsLimit) {
    throw new Error('AIRGAP_TOO_LARGE');
  }

  const salt = new Uint8Array(SALT_BYTES);
  const iv = new Uint8Array(IV_BYTES);
  window.crypto.getRandomValues(salt);
  window.crypto.getRandomValues(iv);

  const key = await deriveKeyFromPin(pin, salt, ['encrypt']);
  const cipherBuf = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    compressed as BufferSource,
  );
  const cipher = new Uint8Array(cipherBuf);

  const bundle = new Uint8Array(MAGIC_BYTES.byteLength + SALT_BYTES + IV_BYTES + cipher.byteLength);
  bundle.set(MAGIC_BYTES, 0);
  bundle.set(salt, MAGIC_BYTES.byteLength);
  bundle.set(iv, MAGIC_BYTES.byteLength + SALT_BYTES);
  bundle.set(cipher, MAGIC_BYTES.byteLength + SALT_BYTES + IV_BYTES);

  const b64 = bytesToBase64Url(bundle);
  const total = Math.max(1, Math.ceil(b64.length / AIRGAP_CHUNK_CHARS));
  const sessionId = randomSessionId();
  const frames: string[] = [];

  for (let i = 0; i < total; i++) {
    const data = b64.slice(i * AIRGAP_CHUNK_CHARS, (i + 1) * AIRGAP_CHUNK_CHARS);
    const index = i + 1;
    const checksum = crc16Hex(`${sessionId}:${index}:${total}:${data}`);
    frames.push(`${AIRGAP_MAGIC}:${sessionId}:${index}:${total}:${checksum}:${data}`);
  }

  return {
    sessionId,
    frames,
    originalBytes,
    compressedBytes: compressed.byteLength,
    encryptedBytes: bundle.byteLength,
    meta: {
      name: file.name,
      mimeType: (file.type || 'application/octet-stream').toLowerCase(),
    },
  };
}

/**
 * Checks whether a scanned QR string belongs to an animated air-gap sequence
 * and validates its CRC-16 frame checksum.
 */
export function parseAirGapFrame(raw: string): ParsedAirGapFrame | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith(`${AIRGAP_MAGIC}:`)) return null;

  const parts = trimmed.split(':');
  if (parts.length !== 6) return null;
  const [, sessionId, idxStr, totalStr, checksum, data] = parts;

  if (!/^[a-f0-9]{6}$/.test(sessionId)) return null;
  if (!/^\d+$/.test(idxStr) || !/^\d+$/.test(totalStr)) return null;
  if (!/^[a-f0-9]{4}$/.test(checksum)) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(data)) return null;

  const index = Number(idxStr);
  const total = Number(totalStr);
  if (!Number.isInteger(index) || !Number.isInteger(total) || total < 1 || total > 64) return null;
  if (index < 1 || index > total) return null;

  const expected = crc16Hex(`${sessionId}:${index}:${total}:${data}`);
  if (expected !== checksum) return null;

  return { sessionId, index, total, checksum, data };
}

/**
 * Reassembles all collected chunks, derives AES-GCM key from the recipient's PIN,
 * decrypts and authenticates, then inflates with pako to recover the original file.
 */
export async function reassembleAndDecryptAirGap(
  chunks: Map<number, string>,
  total: number,
  pin: string,
): Promise<{ blob: Blob; meta: AirGapMeta }> {
  if (!isAirGapSupported()) {
    throw new Error('WEB_CRYPTO_UNAVAILABLE');
  }
  if (!/^\d{4,6}$/.test(pin)) {
    throw new Error('INVALID_PIN');
  }
  if (chunks.size !== total) {
    throw new Error('INCOMPLETE_FRAMES');
  }

  let b64 = '';
  for (let i = 1; i <= total; i++) {
    const part = chunks.get(i);
    if (!part) throw new Error('INCOMPLETE_FRAMES');
    b64 += part;
  }

  const bundle = base64UrlToBytes(b64);
  if (bundle.byteLength < MAGIC_BYTES.byteLength + SALT_BYTES + IV_BYTES + 16) {
    throw new Error('CORRUPT_BUNDLE');
  }
  for (let i = 0; i < MAGIC_BYTES.length; i++) {
    if (bundle[i] !== MAGIC_BYTES[i]) {
      throw new Error('CORRUPT_BUNDLE');
    }
  }

  const saltStart = MAGIC_BYTES.byteLength;
  const ivStart = saltStart + SALT_BYTES;
  const cipherStart = ivStart + IV_BYTES;

  const salt = bundle.slice(saltStart, ivStart);
  const iv = bundle.slice(ivStart, cipherStart);
  const cipher = bundle.slice(cipherStart);

  const key = await deriveKeyFromPin(pin, salt, ['decrypt']);
  let compressedBuf: ArrayBuffer;
  try {
    compressedBuf = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      cipher,
    );
  } catch {
    throw new Error('DECRYPT_FAILED');
  }

  let inflated: Uint8Array;
  try {
    inflated = inflate(new Uint8Array(compressedBuf));
  } catch {
    throw new Error('DECOMPRESS_FAILED');
  }

  if (inflated.byteLength < 2) {
    throw new Error('CORRUPT_BUNDLE');
  }
  const dv = new DataView(inflated.buffer, inflated.byteOffset, inflated.byteLength);
  const metaLen = dv.getUint16(0, false);
  if (metaLen <= 0 || 2 + metaLen > inflated.byteLength) {
    throw new Error('CORRUPT_BUNDLE');
  }

  const metaJson = JSON.parse(
    new TextDecoder().decode(inflated.subarray(2, 2 + metaLen)),
  ) as { n?: unknown; m?: unknown };
  const fileBytes = inflated.subarray(2 + metaLen);
  const safeName = typeof metaJson.n === 'string' && metaJson.n.trim() ? metaJson.n.trim() : 'document.pdf';
  const safeMime =
    typeof metaJson.m === 'string' && metaJson.m.trim()
      ? metaJson.m.trim().toLowerCase()
      : 'application/octet-stream';

  return {
    blob: new Blob([fileBytes as BlobPart], { type: safeMime }),
    meta: { name: safeName, mimeType: safeMime },
  };
}
