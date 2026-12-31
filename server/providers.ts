import { createDownloadToken } from './downloadTokens';
import {
  isSafeHttpsImageUrl,
  safeFetchWithRedirects,
  sanitizeFilename,
  type ParsedTarget,
  type PlatformId,
} from './urlSecurity';

export type ErrorCode =
  | 'INVALID_URL'
  | 'UNSUPPORTED_PLATFORM'
  | 'PRIVATE_OR_INACCESSIBLE'
  | 'PROCESSING_FAILED'
  | 'NETWORK_ERROR'
  | 'DOWNLOAD_UNAVAILABLE';

export interface ResolvedFormatOption {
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
  suggestedFilename: string;
  directStream: boolean;
}

export interface ProcessVideoSuccess {
  ok: true;
  platform: PlatformId | 'Direct Video';
  platformId: PlatformId | null;
  normalizedUrl: string;
  title: string;
  author: string | null;
  duration: string | null;
  thumbnailUrl: string | null;
  isDirectVideo: boolean;
  metadataSource: 'direct_headers' | 'official_oembed' | 'meta_oembed_api' | 'authorized_processor' | 'url_detected';
  downloadAvailable: boolean;
  unavailableReason: string | null;
  requiresConfiguration: boolean;
  formats: ResolvedFormatOption[];
}

export interface ProcessVideoError {
  ok: false;
  status: number;
  errorCode: ErrorCode;
  error: string;
}

export interface IntegrationCapabilities {
  directVideo: boolean;
  authorizedProcessorConfigured: boolean;
  metaOembedConfigured: boolean;
  platforms: Record<
    PlatformId,
    {
      metadataMode: 'official_oembed' | 'official_api' | 'authorized_processor' | 'requires_credentials';
      downloadMode: 'authorized_processor' | 'requires_credentials';
    }
  >;
}

const ALLOWED_MEDIA_MIME_PREFIXES = ['video/', 'audio/', 'application/octet-stream'];

const MIME_TO_EXTENSION: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-m4v': 'm4v',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
};

const DEFAULT_RAPIDAPI_FETCH_URL =
  'https://instagram-tiktok-youtube-downloader.p.rapidapi.com/fetch';

function getMediaProcessorConfig(): { apiUrl: string; apiKey: string; hostHeader: string } | null {
  const apiKey = process.env.MEDIA_PROCESSOR_API_KEY?.trim();
  if (!apiKey) return null;

  const rawUrl = process.env.MEDIA_PROCESSOR_API_URL?.trim();
  const apiUrl = rawUrl && /^https?:\/\//i.test(rawUrl) ? rawUrl : DEFAULT_RAPIDAPI_FETCH_URL;

  let fallbackHost = 'instagram-tiktok-youtube-downloader.p.rapidapi.com';
  try {
    fallbackHost = new URL(apiUrl).hostname;
  } catch {
    // keep default
  }

  return {
    apiUrl,
    apiKey,
    hostHeader: process.env.MEDIA_PROCESSOR_API_HOST?.trim() || fallbackHost,
  };
}

export function buildRapidApiRequestUrl(baseApiUrl: string, targetVideoUrl: string): string {
  const endpointUrl = new URL(baseApiUrl);
  if (
    endpointUrl.hostname.toLowerCase().includes('rapidapi.com') &&
    (endpointUrl.pathname === '/' || endpointUrl.pathname === '')
  ) {
    endpointUrl.pathname = '/fetch';
  }
  endpointUrl.searchParams.set('url', targetVideoUrl);
  return endpointUrl.toString();
}

function normalizePlatformLabel(raw: unknown, fallback: PlatformId): PlatformId {
  if (typeof raw !== 'string') return fallback;
  const lower = raw.trim().toLowerCase();
  if (lower.includes('tiktok')) return 'TikTok';
  if (lower.includes('instagram') || lower.includes('insta')) return 'Instagram';
  if (lower.includes('youtube') || lower === 'yt') return 'YouTube';
  if (lower.includes('facebook') || lower === 'fb') return 'Facebook';
  if (lower.includes('snapchat') || lower === 'snap') return 'Snapchat';
  return fallback;
}

function inferExtensionFromUrl(rawUrl: string): string {
  try {
    const pathname = new URL(rawUrl).pathname.toLowerCase();
    for (const ext of ['mp4', 'webm', 'mov', 'm4v', 'mp3', 'm4a']) {
      if (pathname.endsWith(`.${ext}`)) return ext;
    }
  } catch {
    // ignore URL parse error
  }
  return 'mp4';
}

export function getCapabilities(): IntegrationCapabilities {
  const hasProcessor = Boolean(getMediaProcessorConfig());
  const hasMetaOembed = Boolean(
    process.env.META_OEMBED_TOKEN?.trim() ||
      (process.env.META_APP_ID?.trim() && process.env.META_APP_SECRET?.trim())
  );

  return {
    directVideo: true,
    authorizedProcessorConfigured: hasProcessor,
    metaOembedConfigured: hasMetaOembed,
    platforms: {
      YouTube: {
        metadataMode: hasProcessor ? 'authorized_processor' : 'official_oembed',
        downloadMode: hasProcessor ? 'authorized_processor' : 'requires_credentials',
      },
      TikTok: {
        metadataMode: hasProcessor ? 'authorized_processor' : 'official_oembed',
        downloadMode: hasProcessor ? 'authorized_processor' : 'requires_credentials',
      },
      Facebook: {
        metadataMode: hasProcessor ? 'authorized_processor' : hasMetaOembed ? 'official_api' : 'requires_credentials',
        downloadMode: hasProcessor ? 'authorized_processor' : 'requires_credentials',
      },
      Instagram: {
        metadataMode: hasProcessor ? 'authorized_processor' : hasMetaOembed ? 'official_api' : 'requires_credentials',
        downloadMode: hasProcessor ? 'authorized_processor' : 'requires_credentials',
      },
      Snapchat: {
        metadataMode: hasProcessor ? 'authorized_processor' : 'requires_credentials',
        downloadMode: hasProcessor ? 'authorized_processor' : 'requires_credentials',
      },
    },
  };
}

export function formatDurationSeconds(seconds: number | null | undefined): string | null {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return null;
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function parseFilenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;
  const utfMatch = header.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utfMatch?.[1]) {
    try {
      return decodeURIComponent(utfMatch[1].trim().replace(/^["']|["']$/g, ''));
    } catch {
      // fall through
    }
  }
  const simpleMatch = header.match(/filename\s*=\s*"([^"]+)"/i) || header.match(/filename\s*=\s*([^;]+)/i);
  if (simpleMatch?.[1]) {
    return simpleMatch[1].trim().replace(/^["']|["']$/g, '');
  }
  return null;
}

function isMediaContentType(contentType: string): boolean {
  const mime = contentType.split(';')[0].trim().toLowerCase();
  if (!mime) return false;
  return ALLOWED_MEDIA_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix));
}

async function resolveDirectVideo(target: ParsedTarget): Promise<ProcessVideoSuccess | ProcessVideoError> {
  const timeoutMs = Number(process.env.METADATA_TIMEOUT_MS) || 8000;
  const maxBytes = (Number(process.env.MAX_DOWNLOAD_SIZE_MB) || 200) * 1024 * 1024;

  let response: Response;
  let finalUrl: string;
  try {
    const headAttempt = await safeFetchWithRedirects(
      target.normalizedUrl,
      {
        method: 'HEAD',
        headers: { 'User-Agent': 'QuickVideoDownloader/1.0' },
      },
      { timeoutMs }
    );
    response = headAttempt.response;
    finalUrl = headAttempt.finalUrl;

    // Some CDNs block HEAD (405/403) — fall back to a 1-byte ranged GET
    if (response.status === 405 || response.status === 403 || response.status === 400) {
      await response.body?.cancel().catch(() => {});
      const getAttempt = await safeFetchWithRedirects(
        target.normalizedUrl,
        {
          method: 'GET',
          headers: {
            Range: 'bytes=0-0',
            'User-Agent': 'QuickVideoDownloader/1.0',
          },
        },
        { timeoutMs }
      );
      response = getAttempt.response;
      finalUrl = getAttempt.finalUrl;
      await response.body?.cancel().catch(() => {});
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message.startsWith('SSRF_BLOCKED')) {
      return {
        ok: false,
        status: 400,
        errorCode: 'INVALID_URL',
        error: 'Private, local, or restricted network addresses cannot be accessed.',
      };
    }
    return {
      ok: false,
      status: 502,
      errorCode: 'NETWORK_ERROR',
      error: 'Could not reach the remote video server. Please check the link and try again.',
    };
  }

  if (response.status === 401 || response.status === 403) {
    return {
      ok: false,
      status: 403,
      errorCode: 'PRIVATE_OR_INACCESSIBLE',
      error: 'This video file is private or access-restricted and cannot be downloaded.',
    };
  }

  if (response.status === 404) {
    return {
      ok: false,
      status: 404,
      errorCode: 'PRIVATE_OR_INACCESSIBLE',
      error: 'This video file could not be found at the provided link.',
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      status: 502,
      errorCode: 'PROCESSING_FAILED',
      error: `The remote video server returned an error (HTTP ${response.status}).`,
    };
  }

  const contentType = response.headers.get('content-type') || '';
  const mime = contentType.split(';')[0].trim().toLowerCase();
  if (contentType && !isMediaContentType(contentType)) {
    return {
      ok: false,
      status: 422,
      errorCode: 'DOWNLOAD_UNAVAILABLE',
      error: `The link did not return a downloadable video file (received ${mime || 'unknown content type'}).`,
    };
  }

  // Determine exact byte length (support Content-Range on 206 responses)
  let sizeBytes: number | null = null;
  const contentRange = response.headers.get('content-range');
  if (contentRange) {
    const totalMatch = contentRange.match(/\/(\d+)$/);
    if (totalMatch?.[1]) {
      const parsed = Number(totalMatch[1]);
      if (Number.isFinite(parsed) && parsed > 0) sizeBytes = parsed;
    }
  }
  if (sizeBytes === null) {
    const contentLength = response.headers.get('content-length');
    if (contentLength) {
      const parsed = Number(contentLength);
      if (Number.isFinite(parsed) && parsed > 0) sizeBytes = parsed;
    }
  }

  if (sizeBytes !== null && sizeBytes > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      ok: false,
      status: 413,
      errorCode: 'DOWNLOAD_UNAVAILABLE',
      error: `This video exceeds the server's ${maxMb} MB download size limit.`,
    };
  }

  const detectedExt = MIME_TO_EXTENSION[mime] || target.directExtension || 'mp4';
  const headerName = parseFilenameFromContentDisposition(response.headers.get('content-disposition'));
  const pathName = new URL(finalUrl).pathname.split('/').pop() || '';
  let decodedName = headerName || pathName || `video.${detectedExt}`;
  try {
    decodedName = decodeURIComponent(decodedName);
  } catch {
    // keep raw decodedName
  }

  const cleanTitle = decodedName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'Direct Video File';
  const suggestedFilename = sanitizeFilename(decodedName, detectedExt);

  const token = createDownloadToken({
    url: finalUrl,
    filename: suggestedFilename,
    extension: detectedExt,
    contentType: mime || `video/${detectedExt}`,
  });

  const format: ResolvedFormatOption = {
    id: `direct-${detectedExt}`,
    label: `Original ${detectedExt.toUpperCase()}`,
    quality: 'Original',
    container: detectedExt.toUpperCase(),
    extension: detectedExt,
    sizeBytes,
    kind: detectedExt === 'mp3' || detectedExt === 'm4a' || mime.startsWith('audio/') ? 'audio' : 'video',
    hasAudio: true,
    isPrimary: true,
    downloadToken: token,
    suggestedFilename,
    directStream: true,
  };

  return {
    ok: true,
    platform: target.platform ?? 'Direct Video',
    platformId: target.platform,
    normalizedUrl: finalUrl,
    title: cleanTitle,
    author: new URL(finalUrl).hostname.replace(/^www\./, ''),
    duration: null,
    thumbnailUrl: null,
    isDirectVideo: true,
    metadataSource: 'direct_headers',
    downloadAvailable: true,
    unavailableReason: null,
    requiresConfiguration: false,
    formats: [format],
  };
}

interface RawRapidApiResponse {
  ok?: unknown;
  download_url?: unknown;
  thumbnail?: unknown;
  thumbnailUrl?: unknown;
  caption?: unknown;
  title?: unknown;
  author?: unknown;
  duration?: unknown;
  durationSeconds?: unknown;
  platform?: unknown;
  error?: unknown;
  message?: unknown;
}

export function parseRapidApiResponse(
  fallbackPlatform: PlatformId,
  normalizedUrl: string,
  data: RawRapidApiResponse
): ProcessVideoSuccess | ProcessVideoError {
  if (!data || typeof data !== 'object') {
    return {
      ok: false,
      status: 502,
      errorCode: 'PROCESSING_FAILED',
      error: 'The video service returned an unexpected response.',
    };
  }

  if (data.ok === false) {
    const rawMsg =
      typeof data.error === 'string' && data.error.trim()
        ? data.error.trim()
        : typeof data.message === 'string' && data.message.trim()
          ? data.message.trim()
          : '';
    const safeMsg = rawMsg ? rawMsg.slice(0, 200) : '';
    const looksPrivate = /private|login|unavail|not found|deleted|removed/i.test(safeMsg);
    return {
      ok: false,
      status: looksPrivate ? 404 : 422,
      errorCode: looksPrivate ? 'PRIVATE_OR_INACCESSIBLE' : 'PROCESSING_FAILED',
      error:
        safeMsg ||
        `Unable to retrieve a downloadable video for this ${fallbackPlatform} link. Make sure the video is public and try again.`,
    };
  }

  const resolvedPlatform = normalizePlatformLabel(data.platform, fallbackPlatform);
  const rawCaption =
    typeof data.caption === 'string' && data.caption.trim().length > 0
      ? data.caption.trim()
      : typeof data.title === 'string' && data.title.trim().length > 0
        ? data.title.trim()
        : '';
  const title = rawCaption
    ? rawCaption.replace(/\s+/g, ' ').slice(0, 240)
    : `${resolvedPlatform} Video`;

  const author =
    typeof data.author === 'string' && data.author.trim().length > 0
      ? data.author.trim().slice(0, 120)
      : null;

  let duration: string | null = null;
  if (typeof data.duration === 'string' && data.duration.trim().length > 0) {
    const numeric = Number(data.duration.trim());
    duration = Number.isFinite(numeric) && numeric > 0
      ? formatDurationSeconds(numeric)
      : data.duration.trim().slice(0, 24);
  } else if (typeof data.duration === 'number') {
    duration = formatDurationSeconds(data.duration);
  } else if (typeof data.durationSeconds === 'number') {
    duration = formatDurationSeconds(data.durationSeconds);
  }

  const thumbnailUrl = isSafeHttpsImageUrl(data.thumbnail ?? data.thumbnailUrl);

  const rawDownloadUrl =
    typeof data.download_url === 'string' && /^https?:\/\//i.test(data.download_url.trim())
      ? data.download_url.trim()
      : null;

  if (!rawDownloadUrl) {
    return {
      ok: true,
      platform: resolvedPlatform,
      platformId: resolvedPlatform,
      normalizedUrl,
      title,
      author,
      duration,
      thumbnailUrl,
      isDirectVideo: false,
      metadataSource: 'authorized_processor',
      downloadAvailable: false,
      unavailableReason:
        'Video details were loaded, but the service did not return a downloadable video file for this link.',
      requiresConfiguration: false,
      formats: [],
    };
  }

  const ext = inferExtensionFromUrl(rawDownloadUrl);
  const container = ext.toUpperCase();
  const suggestedFilename = sanitizeFilename(title, ext);
  const downloadToken = createDownloadToken({
    url: rawDownloadUrl,
    filename: suggestedFilename,
    extension: ext,
  });

  const format: ResolvedFormatOption = {
    id: `video-${ext}`,
    label: `Video ${container}`,
    quality: 'Original',
    container,
    extension: ext,
    sizeBytes: null,
    kind: ext === 'mp3' || ext === 'm4a' ? 'audio' : 'video',
    hasAudio: true,
    isPrimary: true,
    downloadToken,
    suggestedFilename,
    directStream: false,
  };

  return {
    ok: true,
    platform: resolvedPlatform,
    platformId: resolvedPlatform,
    normalizedUrl,
    title,
    author,
    duration,
    thumbnailUrl,
    isDirectVideo: false,
    metadataSource: 'authorized_processor',
    downloadAvailable: true,
    unavailableReason: null,
    requiresConfiguration: false,
    formats: [format],
  };
}

async function resolveWithAuthorizedProcessor(
  platform: PlatformId,
  normalizedUrl: string
): Promise<ProcessVideoSuccess | ProcessVideoError | null> {
  const cfg = getMediaProcessorConfig();
  if (!cfg) return null;

  const timeoutMs = Number(process.env.METADATA_TIMEOUT_MS) || 20000;
  let requestUrl: string;
  try {
    requestUrl = buildRapidApiRequestUrl(cfg.apiUrl, normalizedUrl);
  } catch {
    return {
      ok: false,
      status: 500,
      errorCode: 'PROCESSING_FAILED',
      error: 'The configured video processing service URL is invalid.',
    };
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-RapidAPI-Key': cfg.apiKey,
    'X-RapidAPI-Host': cfg.hostHeader,
  };

  let response: Response;
  try {
    const attempt = await safeFetchWithRedirects(
      requestUrl,
      {
        method: 'GET',
        headers,
      },
      { timeoutMs }
    );
    response = attempt.response;
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.startsWith('SSRF_BLOCKED')) {
      return {
        ok: false,
        status: 500,
        errorCode: 'PROCESSING_FAILED',
        error: 'The configured video processing service URL is not allowed.',
      };
    }
    return {
      ok: false,
      status: 502,
      errorCode: 'NETWORK_ERROR',
      error: 'Could not reach the video processing service. Please try again.',
    };
  }

  let data: RawRapidApiResponse | null = null;
  try {
    data = (await response.json()) as RawRapidApiResponse;
  } catch {
    data = null;
  }

  if (response.status === 401 || response.status === 403) {
    return {
      ok: false,
      status: 403,
      errorCode: 'PROCESSING_FAILED',
      error: 'The video processing API rejected the request. Please verify your RapidAPI key and subscription.',
    };
  }

  if (response.status === 429) {
    return {
      ok: false,
      status: 429,
      errorCode: 'PROCESSING_FAILED',
      error: 'The video processing service rate limit was reached. Please wait a moment and try again.',
    };
  }

  if (response.status === 404) {
    return {
      ok: false,
      status: 404,
      errorCode: 'PRIVATE_OR_INACCESSIBLE',
      error: 'Video not found or unavailable from this platform.',
    };
  }

  if (!response.ok) {
    const apiErr =
      data && typeof data.error === 'string' && data.error.trim()
        ? data.error.trim().slice(0, 180)
        : data && typeof data.message === 'string' && data.message.trim()
          ? data.message.trim().slice(0, 180)
          : '';
    return {
      ok: false,
      status: 502,
      errorCode: 'PROCESSING_FAILED',
      error:
        apiErr ||
        `The video processing service failed to process this link (HTTP ${response.status}).`,
    };
  }

  if (!data) {
    return {
      ok: false,
      status: 502,
      errorCode: 'PROCESSING_FAILED',
      error: 'The video processing service returned an unreadable response.',
    };
  }

  return parseRapidApiResponse(platform, normalizedUrl, data);
}

async function fetchMetaOEmbedMetadata(
  platform: 'Facebook' | 'Instagram',
  targetUrl: string
): Promise<{ title: string | null; author: string | null; thumbnailUrl: string | null } | null> {
  const directToken = process.env.META_OEMBED_TOKEN?.trim();
  const appId = process.env.META_APP_ID?.trim();
  const appSecret = process.env.META_APP_SECRET?.trim();
  const token = directToken || (appId && appSecret ? `${appId}|${appSecret}` : '');
  if (!token) return null;

  const pathName = platform === 'Instagram' ? 'instagram_oembed' : 'oembed_video';
  const endpoint = `https://graph.facebook.com/v20.0/${pathName}?url=${encodeURIComponent(
    targetUrl
  )}&access_token=${encodeURIComponent(token)}`;

  try {
    const { response } = await safeFetchWithRedirects(
      endpoint,
      { headers: { Accept: 'application/json' } },
      { timeoutMs: 6000 }
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      title?: unknown;
      author_name?: unknown;
      thumbnail_url?: unknown;
    };
    const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : null;
    const author =
      typeof data.author_name === 'string' && data.author_name.trim() ? data.author_name.trim() : null;
    const thumbnailUrl = isSafeHttpsImageUrl(data.thumbnail_url);
    if (!title && !author && !thumbnailUrl) return null;
    return { title, author, thumbnailUrl };
  } catch {
    return null;
  }
}

async function fetchPublicOEmbed(
  platform: PlatformId,
  targetUrl: string
): Promise<
  | { ok: true; title: string | null; author: string | null; thumbnailUrl: string | null }
  | { ok: false; privateOrMissing: boolean }
> {
  let endpoint: string | null = null;
  if (platform === 'YouTube') {
    endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(targetUrl)}&format=json`;
  } else if (platform === 'TikTok') {
    endpoint = `https://www.tiktok.com/oembed?url=${encodeURIComponent(targetUrl)}`;
  }

  if (!endpoint) return { ok: false, privateOrMissing: false };

  try {
    const { response } = await safeFetchWithRedirects(
      endpoint,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'QuickVideoDownloader/1.0',
        },
      },
      { timeoutMs: 6000 }
    );

    if (response.status === 401 || response.status === 403 || response.status === 404) {
      return { ok: false, privateOrMissing: true };
    }
    if (!response.ok) {
      return { ok: false, privateOrMissing: false };
    }

    const data = (await response.json()) as {
      title?: unknown;
      author_name?: unknown;
      thumbnail_url?: unknown;
    };

    const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : null;
    const author =
      typeof data.author_name === 'string' && data.author_name.trim() ? data.author_name.trim() : null;
    const thumbnailUrl = isSafeHttpsImageUrl(data.thumbnail_url);

    if (!title && !author && !thumbnailUrl) {
      return { ok: false, privateOrMissing: false };
    }

    return { ok: true, title, author, thumbnailUrl };
  } catch {
    return { ok: false, privateOrMissing: false };
  }
}

function getUnavailableReason(platform: PlatformId, hasMetadata: boolean): string {
  const prefix = hasMetadata
    ? `Public video details were retrieved from ${platform}. `
    : '';

  switch (platform) {
    case 'YouTube':
      return `${prefix}Direct video file downloads from YouTube are only available when permitted through an authorized video processing service. YouTube's public oEmbed API provides video details only and does not expose downloadable video streams.`;
    case 'TikTok':
      return `${prefix}Direct video file downloads from TikTok require an authorized video processing service to be configured on this server.`;
    case 'Facebook':
      return `${prefix}Facebook requires approved Meta API credentials for video details and an authorized video processing service to enable direct downloads.`;
    case 'Instagram':
      return `${prefix}Instagram requires approved Meta API credentials for video details and an authorized video processing service to enable direct downloads.`;
    case 'Snapchat':
      return `${prefix}Snapchat does not offer a public video download API. Direct downloads require an authorized video processing service to be configured on this server.`;
  }
}

export async function processVideoTarget(
  target: ParsedTarget
): Promise<ProcessVideoSuccess | ProcessVideoError> {
  // 1. Direct public MP4 / WebM / MOV / M4V video URLs
  if (target.isDirectVideo) {
    return resolveDirectVideo(target);
  }

  const platform = target.platform;
  if (!platform) {
    return {
      ok: false,
      status: 400,
      errorCode: 'UNSUPPORTED_PLATFORM',
      error:
        'This platform is not supported. Please paste a public video link from TikTok, Facebook, YouTube, Instagram, Snapchat, or a direct MP4/WebM video URL.',
    };
  }

  // 2. If an authorized media processing API is configured on the server, use it first
  const processorResult = await resolveWithAuthorizedProcessor(platform, target.normalizedUrl);
  if (processorResult && processorResult.ok) {
    return processorResult;
  }

  // 3. For YouTube, if the processor returned no downloadable stream or is unavailable,
  // surface real official oEmbed details with an honest notice (never fabricate formats).
  if (platform === 'YouTube') {
    const oembed = await fetchPublicOEmbed(platform, target.normalizedUrl);
    if (!oembed.ok && oembed.privateOrMissing) {
      return {
        ok: false,
        status: 404,
        errorCode: 'PRIVATE_OR_INACCESSIBLE',
        error: 'This YouTube video appears to be private, unavailable, or removed.',
      };
    }
    if (oembed.ok) {
      const reason =
        processorResult && !processorResult.ok
          ? `${processorResult.error} Public video details were retrieved from YouTube; direct downloads are only available when permitted by an authorized source.`
          : getUnavailableReason(platform, true);
      return {
        ok: true,
        platform,
        platformId: platform,
        normalizedUrl: target.normalizedUrl,
        title: oembed.title || 'YouTube Video',
        author: oembed.author,
        duration: null,
        thumbnailUrl: oembed.thumbnailUrl,
        isDirectVideo: false,
        metadataSource: 'official_oembed',
        downloadAvailable: false,
        unavailableReason: reason,
        requiresConfiguration: !processorResult,
        formats: [],
      };
    }
    if (processorResult && !processorResult.ok) {
      return processorResult;
    }
  } else if (processorResult) {
    return processorResult;
  }

  // 4. Otherwise, fetch real official metadata where legally/publicly available — NEVER fabricate fake formats
  if (platform === 'TikTok') {
    const oembed = await fetchPublicOEmbed(platform, target.normalizedUrl);
    if (!oembed.ok && oembed.privateOrMissing) {
      return {
        ok: false,
        status: 404,
        errorCode: 'PRIVATE_OR_INACCESSIBLE',
        error: 'This TikTok video appears to be private, unavailable, or removed.',
      };
    }
    if (oembed.ok) {
      return {
        ok: true,
        platform,
        platformId: platform,
        normalizedUrl: target.normalizedUrl,
        title: oembed.title || 'TikTok Video',
        author: oembed.author,
        duration: null,
        thumbnailUrl: oembed.thumbnailUrl,
        isDirectVideo: false,
        metadataSource: 'official_oembed',
        downloadAvailable: false,
        unavailableReason: getUnavailableReason(platform, true),
        requiresConfiguration: true,
        formats: [],
      };
    }
  }

  if (platform === 'Facebook' || platform === 'Instagram') {
    const meta = await fetchMetaOEmbedMetadata(platform, target.normalizedUrl);
    if (meta) {
      return {
        ok: true,
        platform,
        platformId: platform,
        normalizedUrl: target.normalizedUrl,
        title: meta.title || `${platform} Video`,
        author: meta.author,
        duration: null,
        thumbnailUrl: meta.thumbnailUrl,
        isDirectVideo: false,
        metadataSource: 'meta_oembed_api',
        downloadAvailable: false,
        unavailableReason: getUnavailableReason(platform, true),
        requiresConfiguration: true,
        formats: [],
      };
    }
  }

  // Honest response when no authorized API credential is configured for this platform
  return {
    ok: false,
    status: 501,
    errorCode: 'DOWNLOAD_UNAVAILABLE',
    error: getUnavailableReason(platform, false),
  };
}
