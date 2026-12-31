export type Language = 'ur' | 'en';
export type ThemeMode = 'light' | 'dark';
export type ActiveTab = 'home' | 'send' | 'scan' | 'history' | 'dashboard' | 'auth' | 'admin';

export type TransferStatus = 'active' | 'scanned' | 'downloading' | 'completed' | 'deleted' | 'expired';

export interface TransferEvent {
  id: string;
  type: 'created' | 'scanned' | 'unlocked' | 'downloading' | 'completed' | 'deleted' | 'expired';
  device?: string;
  timestamp: number;
}

export interface TransferInfo {
  code: string;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: number;
  expiresAt: number;
  oneTime: boolean;
  protected: boolean;
  encrypted?: boolean;
  bundleCount?: number;
  bundleFiles?: string[];
  senderDevice: string;
  status: TransferStatus;
  downloadCount: number;
  scanCount: number;
  lastReceiverDevice?: string;
  previewable: boolean;
  blurProtected?: boolean;
  openedAt?: number;
  destroyedAt?: number;
  downloadProgress?: TransferProgressPayload;
  revokedAt?: number;
  archived?: boolean;
  events: TransferEvent[];
}

export interface TransferProgressPayload {
  code: string;
  percent: number;
  bytesReceived: number;
  totalBytes: number;
  speedBps: number;
  etaSeconds: number;
  device?: string;
  updatedAt: number;
}

export interface TransferReadReceiptPayload {
  code: string;
  openedAt: number;
  destroyedAt?: number;
  device?: string;
  oneTime: boolean;
}

export interface UploadResponse {
  transfer: TransferInfo;
  deleteToken: string;
}

export interface HistoryItem {
  id: string;
  direction: 'sent' | 'received';
  code: string;
  fileName: string;
  mimeType: string;
  size: number;
  timestamp: number;
  peerDevice?: string;
  status: 'completed' | 'active' | 'expired' | 'deleted';
  deleteToken?: string;
  expiresAt?: number;
}

export type UserRole = 'admin' | 'user' | 'guest';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: 'active' | 'suspended';
  createdAt: number;
  lastLoginAt: number;
  transfersCount: number;
}

export interface SystemSettings {
  maxFileSizeMb: number;
  defaultTtlMinutes: 10 | 60 | 1440;
  allowPublicUploads: boolean;
  requireAuthForUpload: boolean;
  allowGuestDemo: boolean;
  archiveAfterDays: number;
  maintenanceNotice: string;
}

export interface AuthPublicStatus {
  adminConfigured: boolean;
  settings: SystemSettings;
}

export interface AdminOverview {
  totalTransfers: number;
  activeTransfers: number;
  completedTransfers: number;
  totalDownloads: number;
  totalScans: number;
  activeStorageBytes: number;
  totalUsers: number;
  activeUsers: number;
  activeSessions: number;
  typeBreakdown: { label: string; count: number; bytes: number }[];
  settings: SystemSettings;
}

export interface AuditLogEntry {
  id: string;
  timestamp: number;
  category: 'auth' | 'transfer' | 'admin' | 'system';
  action: string;
  actor: string;
  target?: string;
}

export type AnalyticsEventType = 'scan' | 'open' | 'download' | 'pin_fail';

export interface TransferAnalyticsEvent {
  id: string;
  transferCode: string;
  fileName: string;
  ownerUserId?: string;
  eventType: AnalyticsEventType;
  device: string;
  deviceFingerprint: string;
  city: string;
  country: string;
  lat?: number;
  lon?: number;
  timestamp: number;
}

export interface SenderTransferSummary {
  code: string;
  fileName: string;
  mimeType: string;
  size: number;
  createdAt: number;
  expiresAt: number;
  revokedAt?: number;
  archived: boolean;
  oneTime: boolean;
  protected: boolean;
  encrypted: boolean;
  status: TransferStatus;
  scanCount: number;
  downloadCount: number;
  uniqueDevices: number;
  pinFailCount: number;
  senderDevice: string;
}

export interface CityStat {
  city: string;
  country: string;
  lat?: number;
  lon?: number;
  count: number;
}

export interface DashboardAnalyticsResponse {
  kpis: {
    totalTransfers: number;
    activeLinks: number;
    revokedLinks: number;
    archivedCount: number;
    totalScans: number;
    uniqueDevices: number;
    totalDownloads: number;
    pinFails: number;
  };
  heatmap: number[]; // 24 hourly buckets (0-23)
  cities: CityStat[];
  transfers: SenderTransferSummary[];
  events: TransferAnalyticsEvent[];
  archiveAfterDays: number;
}

export type WSServerMessage =
  | { type: 'transfer:state'; transfer: TransferInfo }
  | { type: 'transfer:updated'; transfer: TransferInfo }
  | { type: 'transfer:progress'; progress: TransferProgressPayload }
  | { type: 'transfer:read_receipt'; receipt: TransferReadReceiptPayload }
  | { type: 'transfer:not_found'; code: string }
  | { type: 'pong' };
