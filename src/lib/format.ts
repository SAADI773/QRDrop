export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx += 1;
  }
  const decimals = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(decimals)} ${units[unitIdx]}`;
}

export function formatCountdown(expiresAt: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((expiresAt - now) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTtlLabel(minutes: number, lang: 'ur' | 'en'): string {
  if (minutes === 1440) return lang === 'ur' ? '24 گھنٹے' : '24 hours';
  if (minutes === 60) return lang === 'ur' ? '1 گھنٹہ' : '1 hour';
  if (minutes >= 60 && minutes % 60 === 0) {
    const hrs = minutes / 60;
    return lang === 'ur' ? `${hrs} گھنٹے` : `${hrs} hours`;
  }
  return lang === 'ur' ? `${minutes} منٹ` : `${minutes} min`;
}

export function formatRelativeTime(timestamp: number, lang: 'ur' | 'en'): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 10) return lang === 'ur' ? 'ابھی' : 'Just now';
  if (diffSec < 60) return lang === 'ur' ? `${diffSec} سیکنڈ پہلے` : `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return lang === 'ur' ? `${mins} منٹ پہلے` : `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return lang === 'ur' ? `${hours} گھنٹے پہلے` : `${hours}h ago`;
  const d = new Date(timestamp);
  return d.toLocaleDateString(lang === 'ur' ? 'ur-PK' : 'en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatClockTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatShortTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatEta(seconds: number, lang: 'ur' | 'en'): string {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return lang === 'ur' ? 'چند سیکنڈ' : '<1s';
  }
  const s = Math.ceil(seconds);
  if (s < 60) {
    return lang === 'ur' ? `${s} سیکنڈ` : `${s}s`;
  }
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins < 60) {
    if (rem === 0 || mins >= 5) {
      return lang === 'ur' ? `${mins} منٹ` : `${mins} min`;
    }
    return lang === 'ur' ? `${mins} منٹ ${rem} سیکنڈ` : `${mins}m ${rem}s`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return lang === 'ur' ? `${hrs} گھنٹہ ${remMins} منٹ` : `${hrs}h ${remMins}m`;
}

export function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Device';
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android';
  if (/Macintosh/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Browser';
}

export function formatCodeDisplay(code: string): string {
  const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length === 6) {
    return `${clean.slice(0, 3)}-${clean.slice(3)}`;
  }
  return clean;
}

export function extractTransferCode(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // Try parsing as URL containing ?receive=CODE or ?code=CODE
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const param = url.searchParams.get('receive') || url.searchParams.get('code');
      if (param) {
        const clean = param.toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (/^[A-Z0-9]{6}$/.test(clean)) return clean;
      }
      const pathMatch = url.pathname.match(/\/([A-Z0-9]{6})$/i);
      if (pathMatch) {
        return pathMatch[1].toUpperCase();
      }
    }
  } catch {
    // Fall through to plain code check
  }

  // Try plain 6-character code (with optional dash/space)
  const plain = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^[A-Z0-9]{6}$/.test(plain)) {
    return plain;
  }

  // Fallback: match receive=CODE inside partial string
  const paramMatch = trimmed.match(/[?&](?:receive|code)=([A-Z0-9]{6})/i);
  if (paramMatch) {
    return paramMatch[1].toUpperCase();
  }

  return null;
}

export function getShortFileExtension(fileName: string, mimeType: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot > 0 && dot < fileName.length - 1) {
    const ext = fileName.slice(dot + 1).toUpperCase();
    if (ext.length <= 5 && /^[A-Z0-9]+$/.test(ext)) {
      return ext;
    }
  }
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.startsWith('image/')) return 'IMG';
  if (mimeType.startsWith('video/')) return 'VID';
  if (mimeType.startsWith('audio/')) return 'AUD';
  return 'FILE';
}
