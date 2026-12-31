export type Language = 'ur' | 'en';
export type ThemeMode = 'light' | 'dark';
export type ActiveTab = 'home' | 'send' | 'scan' | 'history';

export type TransferStatus = 'active' | 'scanned' | 'downloading' | 'completed' | 'deleted' | 'expired';

export interface TransferEvent {
  id: string;
  type: 'created' | 'scanned' | 'downloading' | 'completed' | 'deleted' | 'expired';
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

export type WSServerMessage =
  | { type: 'transfer:state'; transfer: TransferInfo }
  | { type: 'transfer:updated'; transfer: TransferInfo }
  | { type: 'transfer:not_found'; code: string }
  | { type: 'pong' };
