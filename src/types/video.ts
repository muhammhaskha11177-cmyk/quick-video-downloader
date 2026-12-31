export type PlatformId = 'TikTok' | 'Facebook' | 'YouTube' | 'Instagram' | 'Snapchat';

export type DownloaderState =
  | 'empty'
  | 'processing'
  | 'ready'
  | 'downloading'
  | 'completed'
  | 'error';

export type ErrorCode =
  | 'INVALID_URL'
  | 'UNSUPPORTED_PLATFORM'
  | 'PRIVATE_OR_INACCESSIBLE'
  | 'PROCESSING_FAILED'
  | 'NETWORK_ERROR'
  | 'DOWNLOAD_UNAVAILABLE';

export interface FormatOption {
  id: string;
  label: string;
  quality: string;
  container: string;
  extension: string;
  sizeBytes: number | null;
  kind: 'video' | 'audio';
  hasAudio: boolean;
  isPrimary?: boolean;
  downloadToken: string;
  formatId?: string;
  suggestedFilename: string;
  directStream: boolean;
}

export interface VideoResult {
  platform: PlatformId | 'Direct Video';
  platformId: PlatformId | null;
  url: string;
  title: string;
  author: string | null;
  duration: string | null;
  thumbnailUrl: string | null;
  isDirectVideo: boolean;
  isLiveMetadata: boolean;
  metadataSource:
    | 'direct_headers'
    | 'official_oembed'
    | 'meta_oembed_api'
    | 'authorized_processor'
    | 'url_detected';
  downloadAvailable: boolean;
  unavailableReason: string | null;
  requiresConfiguration: boolean;
  formats: FormatOption[];
}

export interface DownloaderError {
  code: ErrorCode;
  message: string;
}

export interface ActiveDownload {
  format: FormatOption;
  progressPercent: number | null;
  receivedBytes: number;
  totalBytes: number | null;
  filename: string;
}

export interface PlatformCapabilities {
  metadataMode: 'official_oembed' | 'official_api' | 'authorized_processor' | 'requires_credentials';
  downloadMode: 'authorized_processor' | 'requires_credentials';
}

export interface ServerCapabilities {
  directVideo: boolean;
  authorizedProcessorConfigured: boolean;
  metaOembedConfigured: boolean;
  platforms: Record<PlatformId, PlatformCapabilities>;
}

export interface PlatformConfig {
  id: PlatformId;
  cardTitle: string;
  description: string;
  formatsLabel: string;
  urlHint: string;
}

export type InfoDialogType = 'about' | 'contact' | 'privacy' | 'terms' | null;
