import { zip } from 'fflate';
import type { Zippable } from 'fflate';

const MAGIC_HEADER = new Uint8Array([0x51, 0x52, 0x45, 0x31]); // "QRE1"
const IV_LENGTH = 12;
const KEY_LENGTH_BYTES = 32; // AES-256
const BASE64URL_KEY_REGEX = /^[A-Za-z0-9_-]{43}$/;

export interface E2EEMetadata {
  name: string;
  mimeType: string;
  bundleCount?: number;
  bundleFiles?: string[];
}

export function isE2EESupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.crypto !== 'undefined' &&
    typeof window.crypto.subtle !== 'undefined' &&
    typeof window.crypto.getRandomValues === 'function'
  );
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

export function isValidKeyFormat(raw: string | null | undefined): boolean {
  if (!raw) return false;
  return BASE64URL_KEY_REGEX.test(raw.trim());
}

/**
 * Extract decryption key strictly from URL hash fragment (#k=...) or bare key string.
 * Fragments are never transmitted to the HTTP server.
 */
export function extractKeyFromInput(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (BASE64URL_KEY_REGEX.test(trimmed)) {
    return trimmed;
  }

  const hashMatch = trimmed.match(/#(?:[^&]*&)?k=([A-Za-z0-9_-]{43})(?:&|$)/);
  if (hashMatch && BASE64URL_KEY_REGEX.test(hashMatch[1])) {
    return hashMatch[1];
  }

  const looseMatch = trimmed.match(/k=([A-Za-z0-9_-]{43})/);
  if (looseMatch && BASE64URL_KEY_REGEX.test(looseMatch[1])) {
    return looseMatch[1];
  }

  return null;
}

function dedupeFileName(rawName: string, used: Set<string>): string {
  const clean =
    (rawName.split(/[\\/]/).pop() || 'file')
      .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_')
      .replace(/\.\./g, '_')
      .trim()
      .slice(0, 160) || 'file';

  if (!used.has(clean.toLowerCase())) {
    used.add(clean.toLowerCase());
    return clean;
  }

  const dot = clean.lastIndexOf('.');
  const stem = dot > 0 ? clean.slice(0, dot) : clean;
  const ext = dot > 0 ? clean.slice(dot) : '';
  let i = 2;
  while (i < 1000) {
    const candidate = `${stem} (${i})${ext}`.slice(0, 160);
    if (!used.has(candidate.toLowerCase())) {
      used.add(candidate.toLowerCase());
      return candidate;
    }
    i += 1;
  }
  const fallback = `${stem}-${i}${ext}`.slice(0, 160);
  used.add(fallback.toLowerCase());
  return fallback;
}

function shouldSkipCompression(file: File): boolean {
  const t = (file.type || '').toLowerCase();
  if (
    t.startsWith('image/') ||
    t.startsWith('video/') ||
    t.startsWith('audio/') ||
    t === 'application/zip' ||
    t === 'application/x-zip-compressed' ||
    t === 'application/pdf'
  ) {
    return true;
  }
  return /\.(jpe?g|png|webp|gif|heic|mp4|mov|webm|mp3|aac|zip|rar|7z|gz|pdf)$/i.test(file.name);
}

/**
 * Bundles multiple files into a single ZIP archive entirely inside the browser
 * so unencrypted contents never leave the sender's device.
 */
export async function buildClientZip(
  files: File[],
  customName?: string,
): Promise<{ blob: Blob; fileName: string; entryNames: string[] }> {
  const used = new Set<string>();
  const zipInput: Zippable = {};
  const entryNames: string[] = [];

  for (const file of files) {
    const entryName = dedupeFileName(file.name, used);
    entryNames.push(entryName);
    const bytes = new Uint8Array(await file.arrayBuffer());
    zipInput[entryName] = [bytes, { level: shouldSkipCompression(file) ? 0 : 3 }];
  }

  const zipped = await new Promise<Uint8Array>((resolve, reject) => {
    zip(zipInput, (err, data) => {
      if (err) reject(err);
      else resolve(data);
    });
  });

  const baseName = (customName || 'QRDrop-Bundle')
    .replace(/\.zip$/i, '')
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, '_')
    .trim()
    .slice(0, 60);

  return {
    blob: new Blob([zipped as BlobPart], { type: 'application/zip' }),
    fileName: `${baseName || 'QRDrop-Bundle'}.zip`,
    entryNames,
  };
}

/**
 * Encrypts file metadata + raw payload bytes using AES-256-GCM.
 * Returns the opaque encrypted Blob (safe for server storage) and base64url key (for URL fragment #k=...).
 */
export async function encryptFilePayload(
  source: Blob,
  meta: E2EEMetadata,
): Promise<{ encryptedBlob: Blob; keyBase64Url: string }> {
  if (!isE2EESupported()) {
    throw new Error('WEB_CRYPTO_UNAVAILABLE');
  }

  const rawKey = new Uint8Array(KEY_LENGTH_BYTES);
  window.crypto.getRandomValues(rawKey);
  const cryptoKey = await window.crypto.subtle.importKey(
    'raw',
    rawKey,
    { name: 'AES-GCM' },
    false,
    ['encrypt'],
  );

  const iv = new Uint8Array(IV_LENGTH);
  window.crypto.getRandomValues(iv);

  const encoder = new TextEncoder();
  const metaBytes = encoder.encode(JSON.stringify(meta));
  const payloadBytes = new Uint8Array(await source.arrayBuffer());

  // Plaintext envelope: [4-byte uint32BE metaLen][meta JSON bytes][file bytes]
  const plaintext = new Uint8Array(4 + metaBytes.byteLength + payloadBytes.byteLength);
  const view = new DataView(plaintext.buffer);
  view.setUint32(0, metaBytes.byteLength, false);
  plaintext.set(metaBytes, 4);
  plaintext.set(payloadBytes, 4 + metaBytes.byteLength);

  const ciphertextBuf = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    plaintext,
  );
  const ciphertext = new Uint8Array(ciphertextBuf);

  // Wire envelope: ["QRE1"][12-byte IV][ciphertext + 16-byte GCM tag]
  const envelope = new Uint8Array(MAGIC_HEADER.byteLength + IV_LENGTH + ciphertext.byteLength);
  envelope.set(MAGIC_HEADER, 0);
  envelope.set(iv, MAGIC_HEADER.byteLength);
  envelope.set(ciphertext, MAGIC_HEADER.byteLength + IV_LENGTH);

  const keyBase64Url = bytesToBase64Url(rawKey);
  rawKey.fill(0);

  return {
    encryptedBlob: new Blob([envelope as BlobPart], { type: 'application/octet-stream' }),
    keyBase64Url,
  };
}

/**
 * Decrypts and authenticates an encrypted QRE1 envelope inside the browser.
 * Throws if the key is wrong, truncated, or if ciphertext was tampered with.
 */
export async function decryptFilePayload(
  envelope: Uint8Array,
  keyBase64Url: string,
): Promise<{ blob: Blob; meta: E2EEMetadata }> {
  if (!isE2EESupported()) {
    throw new Error('WEB_CRYPTO_UNAVAILABLE');
  }
  if (!isValidKeyFormat(keyBase64Url)) {
    throw new Error('INVALID_KEY');
  }
  if (envelope.byteLength < MAGIC_HEADER.byteLength + IV_LENGTH + 16) {
    throw new Error('CORRUPT_ENVELOPE');
  }
  for (let i = 0; i < MAGIC_HEADER.length; i++) {
    if (envelope[i] !== MAGIC_HEADER[i]) {
      throw new Error('CORRUPT_ENVELOPE');
    }
  }

  const iv = envelope.slice(MAGIC_HEADER.byteLength, MAGIC_HEADER.byteLength + IV_LENGTH);
  const ciphertext = envelope.slice(MAGIC_HEADER.byteLength + IV_LENGTH);

  const rawKey = base64UrlToBytes(keyBase64Url.trim());
  const cryptoKey = await window.crypto.subtle.importKey(
    'raw',
    rawKey as BufferSource,
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  );
  rawKey.fill(0);

  let plaintextBuf: ArrayBuffer;
  try {
    plaintextBuf = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      cryptoKey,
      ciphertext,
    );
  } catch {
    throw new Error('DECRYPT_FAILED');
  }

  const plaintext = new Uint8Array(plaintextBuf);
  if (plaintext.byteLength < 4) {
    throw new Error('CORRUPT_ENVELOPE');
  }

  const view = new DataView(plaintext.buffer, plaintext.byteOffset, plaintext.byteLength);
  const metaLen = view.getUint32(0, false);
  if (metaLen <= 0 || 4 + metaLen > plaintext.byteLength) {
    throw new Error('CORRUPT_ENVELOPE');
  }

  const metaBytes = plaintext.subarray(4, 4 + metaLen);
  const parsed = JSON.parse(new TextDecoder().decode(metaBytes)) as Partial<E2EEMetadata>;
  const safeName = typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : 'file';
  const safeMime =
    typeof parsed.mimeType === 'string' && parsed.mimeType.trim()
      ? parsed.mimeType.trim().toLowerCase()
      : 'application/octet-stream';

  const fileBytes = plaintext.subarray(4 + metaLen);
  const meta: E2EEMetadata = {
    name: safeName,
    mimeType: safeMime,
    bundleCount: typeof parsed.bundleCount === 'number' ? parsed.bundleCount : undefined,
    bundleFiles: Array.isArray(parsed.bundleFiles)
      ? parsed.bundleFiles.filter((x): x is string => typeof x === 'string')
      : undefined,
  };

  return {
    blob: new Blob([fileBytes as BlobPart], { type: safeMime }),
    meta,
  };
}
