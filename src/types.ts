export type Language = 'ur' | 'en';
export type ThemeMode = 'light' | 'dark';
export type ActiveTab = 'home' | 'send' | 'scan' | 'history' | 'auth' | 'admin';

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
  events: TransferEvent[];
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

export type WSServerMessage =
  | { type: 'transfer:state'; transfer: TransferInfo }
  | { type: 'transfer:updated'; transfer: TransferInfo }
  | { type: 'transfer:not_found'; code: string }
  | { type: 'pong' };
