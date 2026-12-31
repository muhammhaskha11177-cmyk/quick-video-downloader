import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ErrorCode, ResolvedFormatOption } from './providers';
import {
  formatDurationSeconds,
} from './providers';
import {
  isSafeHttpsImageUrl,
  sanitizeFilename,
  type PlatformId,
} from './urlSecurity';

export const DEFAULT_BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const YTDLP_BIN = process.env.YTDLP_BIN?.trim() || 'yt-dlp';
const YTDLP_INFO_TIMEOUT_MS = Math.max(8000, Number(process.env.METADATA_TIMEOUT_MS) || 30000);
const SAFE_FORMAT_ID_REGEX = /^[A-Za-z0-9+_-]{1,32}$/;

let cachedYtDlpVersion: string | null | undefined;

export function getYtDlpVersion(forceRefresh = false): string | null {
  if (!forceRefresh && cachedYtDlpVersion !== undefined) {
    return cachedYtDlpVersion;
  }
  try {
    const check = spawnSync(YTDLP_BIN, ['--version'], {
      shell: false,
      timeout: 5000,
      encoding: 'utf8',
    });
    if (check.status === 0 && check.stdout?.trim()) {
      cachedYtDlpVersion = check.stdout.trim();
      return cachedYtDlpVersion;
    }
  } catch {
    // binary not available
  }
  cachedYtDlpVersion = null;
  return null;
}

export function isYtDlpInstalled(): boolean {
  return Boolean(getYtDlpVersion());
}

export function isValidFormatId(formatId: string | undefined | null): formatId is string {
  if (!formatId || typeof formatId !== 'string') return false;
  return SAFE_FORMAT_ID_REGEX.test(formatId.trim());
}

export function decodeCookiesEnv(raw: string | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // If it already looks like Netscape cookies.txt content, normalize CRLF/literal \n
  if (
    trimmed.includes('# Netscape HTTP Cookie File') ||
    trimmed.includes('# HTTP Cookie File') ||
    trimmed.includes('.youtube.com\t') ||
    trimmed.includes('.youtube.com ')
  ) {
    return trimmed.replace(/\\n/g, '\n');
  }

  // Otherwise try decoding as base64 (useful for single-line Render env vars)
  try {
    const decoded = Buffer.from(trimmed, 'base64').toString('utf8').trim();
    if (
      decoded.includes('# Netscape HTTP Cookie File') ||
      decoded.includes('# HTTP Cookie File') ||
      decoded.includes('.youtube.com')
    ) {
      return decoded;
    }
  } catch {
    // fall through
  }

  return trimmed.replace(/\\n/g, '\n');
}

export interface TempCookieFile {
  filePath: string;
  cleanup: () => void;
}

export function createTempCookieFile(platform: PlatformId | null): TempCookieFile | null {
  if (platform !== 'YouTube') return null;
  const cookieText = decodeCookiesEnv(process.env.YOUTUBE_COOKIES);
  if (!cookieText) return null;

  const fileName = `qvd-yt-cookies-${crypto.randomBytes(12).toString('hex')}.txt`;
  const filePath = path.join(os.tmpdir(), fileName);
  fs.writeFileSync(filePath, cookieText, { encoding: 'utf8', mode: 0o600 });

  let cleaned = false;
  return {
    filePath,
    cleanup: () => {
      if (cleaned) return;
      cleaned = true;
      try {
        fs.unlinkSync(filePath);
      } catch {
        // ignore cleanup error
      }
    },
  };
}

export function buildCommonYtDlpArgs(
  platform: PlatformId | null,
  cookieFilePath: string | null
): string[] {
  const args = [
    '--no-playlist',
    '--no-warnings',
    '--no-color',
    '--geo-bypass',
    '--user-agent',
    DEFAULT_BROWSER_USER_AGENT,
    '--add-header',
    'Accept-Language: en-US,en;q=0.9',
    '--add-header',
    'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  ];

  if (platform === 'YouTube') {
    args.push(
      '--extractor-args',
      'youtube:player_client=android,web,tv_embedded'
    );
    if (cookieFilePath) {
      args.push('--cookies', cookieFilePath);
    }
  }

  if (platform === 'Snapchat') {
    args.push('--add-header', 'Referer: https://www.snapchat.com/');
  }

  return args;
}

export interface ClassifiedYtDlpError {
  status: number;
  errorCode: ErrorCode;
  error: string;
  requiresCookies?: boolean;
}

export function classifyYtDlpError(
  platform: PlatformId | null,
  stderr: string
): ClassifiedYtDlpError {
  const text = (stderr || '').toLowerCase();

  if (text.includes('drm')) {
    return {
      status: 403,
      errorCode: 'PRIVATE_OR_INACCESSIBLE',
      error: 'This video is DRM-protected and cannot be downloaded.',
    };
  }

  if (platform === 'Snapchat') {
    if (
      text.includes('private') ||
      text.includes('login') ||
      text.includes('sign in') ||
      text.includes('401') ||
      text.includes('403') ||
      text.includes('not available') ||
      text.includes('unable to extract') ||
      text.includes('video unavailable') ||
      text.includes('account')
    ) {
      return {
        status: 403,
        errorCode: 'PRIVATE_OR_INACCESSIBLE',
        error: 'This Snapchat link is private',
      };
    }
    return {
      status: 502,
      errorCode: 'PROCESSING_FAILED',
      error: 'Could not retrieve this Snapchat video right now. Make sure the Spotlight or story link is public.',
    };
  }

  if (platform === 'YouTube') {
    if (
      text.includes('not a bot') ||
      text.includes('bot check') ||
      text.includes('captcha') ||
      text.includes('sign in to confirm') ||
      text.includes('po token')
    ) {
      return {
        status: 403,
        errorCode: 'PRIVATE_OR_INACCESSIBLE',
        requiresCookies: true,
        error:
          'YouTube blocked this server with a bot-verification check. Set YOUTUBE_COOKIES in the backend environment variables (or retry later from a non-flagged network).',
      };
    }

    if (
      text.includes('http error 400') ||
      text.includes('bad request') ||
      text.includes('precondition check failed') ||
      text.includes('invalid argument')
    ) {
      return {
        status: 400,
        errorCode: 'PROCESSING_FAILED',
        requiresCookies: true,
        error:
          'YouTube rejected this request (HTTP 400). Update yt-dlp to the latest version on the server and configure YOUTUBE_COOKIES if YouTube is blocking automated requests.',
      };
    }

    if (
      text.includes('private video') ||
      text.includes('this video is private') ||
      text.includes('members-only') ||
      text.includes('join this channel') ||
      text.includes('age-restricted') ||
      text.includes('confirm your age') ||
      text.includes('video unavailable')
    ) {
      return {
        status: 403,
        errorCode: 'PRIVATE_OR_INACCESSIBLE',
        error: 'This YouTube video is private, age-restricted, members-only, or unavailable.',
      };
    }

    if (text.includes('http error 429') || text.includes('too many requests')) {
      return {
        status: 429,
        errorCode: 'PROCESSING_FAILED',
        requiresCookies: true,
        error: 'YouTube temporarily rate-limited this server. Please wait a bit or configure YOUTUBE_COOKIES.',
      };
    }
  }

  if (
    text.includes('private') ||
    text.includes('login required') ||
    text.includes('sign in')
  ) {
    return {
      status: 403,
      errorCode: 'PRIVATE_OR_INACCESSIBLE',
      error: 'This video is private or requires login and cannot be downloaded.',
    };
  }

  if (text.includes('not found') || text.includes('404')) {
    return {
      status: 404,
      errorCode: 'PRIVATE_OR_INACCESSIBLE',
      error: 'This video could not be found or has been removed.',
    };
  }

  return {
    status: 502,
    errorCode: 'PROCESSING_FAILED',
    error: 'Could not extract video details from this link. Please verify the link is public and try again.',
  };
}

interface RawYtDlpFormat {
  format_id?: unknown;
  ext?: unknown;
  height?: unknown;
  width?: unknown;
  vcodec?: unknown;
  acodec?: unknown;
  filesize?: unknown;
  filesize_approx?: unknown;
  abr?: unknown;
  fps?: unknown;
  has_drm?: unknown;
  format_note?: unknown;
}

interface RawYtDlpInfo {
  title?: unknown;
  thumbnail?: unknown;
  duration?: unknown;
  uploader?: unknown;
  channel?: unknown;
  formats?: unknown;
}

export interface YtDlpFormatInfo extends ResolvedFormatOption {
  formatId: string;
}

export interface YtDlpInfoSuccess {
  ok: true;
  platform: PlatformId;
  platformId: PlatformId;
  normalizedUrl: string;
  title: string;
  author: string | null;
  duration: string | null;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
  formats: YtDlpFormatInfo[];
}

export interface YtDlpInfoError {
  ok: false;
  status: number;
  errorCode: ErrorCode;
  error: string;
  requiresCookies?: boolean;
}

export function parseYtDlpInfoJson(
  platform: PlatformId,
  normalizedUrl: string,
  raw: RawYtDlpInfo
): YtDlpInfoSuccess {
  const title =
    typeof raw.title === 'string' && raw.title.trim()
      ? raw.title.trim().slice(0, 240)
      : `${platform} Video`;
  const author =
    typeof raw.channel === 'string' && raw.channel.trim()
      ? raw.channel.trim().slice(0, 120)
      : typeof raw.uploader === 'string' && raw.uploader.trim()
        ? raw.uploader.trim().slice(0, 120)
        : null;
  const durationSeconds =
    typeof raw.duration === 'number' && Number.isFinite(raw.duration) && raw.duration > 0
      ? Math.round(raw.duration)
      : null;
  const duration = formatDurationSeconds(durationSeconds);
  const thumbnailUrl = isSafeHttpsImageUrl(raw.thumbnail);

  const rawFormats = Array.isArray(raw.formats) ? (raw.formats as RawYtDlpFormat[]) : [];
  const videoCandidates: { fmt: YtDlpFormatInfo; height: number; isMp4: boolean }[] = [];
  const audioCandidates: { fmt: YtDlpFormatInfo; abr: number }[] = [];
  const seenKeys = new Set<string>();

  for (const entry of rawFormats) {
    if (!entry || entry.has_drm === true) continue;
    const fmtId = typeof entry.format_id === 'string' ? entry.format_id.trim() : '';
    if (!isValidFormatId(fmtId)) continue;

    const ext =
      typeof entry.ext === 'string' && /^[a-z0-9]{2,5}$/i.test(entry.ext.trim())
        ? entry.ext.trim().toLowerCase()
        : 'mp4';

    if (ext === 'mhtml' || ext === 'vtt' || ext === 'srt' || ext === 'ttml') continue;

    const vcodec = typeof entry.vcodec === 'string' ? entry.vcodec.toLowerCase() : 'none';
    const acodec = typeof entry.acodec === 'string' ? entry.acodec.toLowerCase() : 'none';
    const hasVideo = vcodec !== 'none' && vcodec !== '';
    const hasAudio = acodec !== 'none' && acodec !== '';

    const rawSize =
      typeof entry.filesize === 'number' && entry.filesize > 0
        ? entry.filesize
        : typeof entry.filesize_approx === 'number' && entry.filesize_approx > 0
          ? entry.filesize_approx
          : null;
    const sizeBytes = rawSize !== null ? Math.round(rawSize) : null;

    if (hasVideo && hasAudio) {
      const height = typeof entry.height === 'number' && entry.height > 0 ? Math.round(entry.height) : 0;
      const quality = height > 0 ? `${height}p` : 'Standard';
      const dedupeKey = `v-${quality}-${ext}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      const suggestedFilename = sanitizeFilename(title, ext);
      videoCandidates.push({
        height,
        isMp4: ext === 'mp4',
        fmt: {
          id: fmtId,
          formatId: fmtId,
          label: height > 0 ? `${quality} ${ext.toUpperCase()}` : `Video ${ext.toUpperCase()}`,
          quality,
          container: ext.toUpperCase(),
          extension: ext,
          sizeBytes,
          kind: 'video',
          hasAudio: true,
          downloadToken: '',
          suggestedFilename,
          directStream: true,
        },
      });
    } else if (!hasVideo && hasAudio && (ext === 'm4a' || ext === 'mp3' || ext === 'webm' || ext === 'ogg')) {
      const abr = typeof entry.abr === 'number' && entry.abr > 0 ? Math.round(entry.abr) : 0;
      const dedupeKey = `a-${ext}-${abr}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      const suggestedFilename = sanitizeFilename(title, ext);
      audioCandidates.push({
        abr,
        fmt: {
          id: fmtId,
          formatId: fmtId,
          label: abr > 0 ? `Audio ${abr} kbps` : `Audio ${ext.toUpperCase()}`,
          quality: abr > 0 ? `${abr} kbps` : 'Audio',
          container: ext.toUpperCase(),
          extension: ext,
          sizeBytes,
          kind: 'audio',
          hasAudio: true,
          downloadToken: '',
          suggestedFilename,
          directStream: true,
        },
      });
    }
  }

  videoCandidates.sort((a, b) => {
    if (b.height !== a.height) return b.height - a.height;
    return Number(b.isMp4) - Number(a.isMp4);
  });
  audioCandidates.sort((a, b) => b.abr - a.abr);

  const selectedVideos = videoCandidates.slice(0, 6).map((v) => v.fmt);
  const selectedAudios = audioCandidates.slice(0, 3).map((a) => a.fmt);

  const formats: YtDlpFormatInfo[] = [...selectedVideos, ...selectedAudios];

  // Always offer a safe best muxed fallback format if yt-dlp returned only adaptive streams
  if (selectedVideos.length === 0) {
    const fallbackId = 'best';
    formats.unshift({
      id: fallbackId,
      formatId: fallbackId,
      label: 'Best Available MP4',
      quality: 'Best',
      container: 'MP4',
      extension: 'mp4',
      sizeBytes: null,
      kind: 'video',
      hasAudio: true,
      isPrimary: true,
      downloadToken: '',
      suggestedFilename: sanitizeFilename(title, 'mp4'),
      directStream: true,
    });
  } else {
    formats[0].isPrimary = true;
  }

  return {
    ok: true,
    platform,
    platformId: platform,
    normalizedUrl,
    title,
    author,
    duration,
    durationSeconds,
    thumbnailUrl,
    formats,
  };
}

export async function fetchYtDlpInfo(
  platform: PlatformId,
  normalizedUrl: string
): Promise<YtDlpInfoSuccess | YtDlpInfoError> {
  if (!isYtDlpInstalled()) {
    return {
      ok: false,
      status: 503,
      errorCode: 'DOWNLOAD_UNAVAILABLE',
      error:
        'yt-dlp is not installed on this server yet. Deploy the included render-backend service on Render.com (or install yt-dlp locally) and set VITE_API_URL.',
    };
  }

  const cookieFile = createTempCookieFile(platform);
  const args = [
    ...buildCommonYtDlpArgs(platform, cookieFile?.filePath ?? null),
    '--dump-single-json',
    '--skip-download',
    '--',
    normalizedUrl,
  ];

  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let settled = false;

    const proc = spawn(YTDLP_BIN, args, {
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const finish = (result: YtDlpInfoSuccess | YtDlpInfoError) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cookieFile?.cleanup();
      resolve(result);
    };

    const timer = setTimeout(() => {
      if (!proc.killed) proc.kill('SIGKILL');
      finish({
        ok: false,
        status: 504,
        errorCode: 'NETWORK_ERROR',
        error: 'Timed out while retrieving video information. Please try again.',
      });
    }, YTDLP_INFO_TIMEOUT_MS);

    proc.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < 5 * 1024 * 1024) {
        stdout += chunk.toString('utf8');
      }
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 64 * 1024) {
        stderr += chunk.toString('utf8');
      }
    });

    proc.on('error', () => {
      finish({
        ok: false,
        status: 503,
        errorCode: 'DOWNLOAD_UNAVAILABLE',
        error: 'Could not start yt-dlp on the server.',
      });
    });

    proc.on('close', (code) => {
      if (code !== 0) {
        const classified = classifyYtDlpError(platform, stderr);
        finish({ ok: false, ...classified });
        return;
      }

      try {
        const parsed = JSON.parse(stdout) as RawYtDlpInfo;
        finish(parseYtDlpInfoJson(platform, normalizedUrl, parsed));
      } catch {
        finish({
          ok: false,
          status: 502,
          errorCode: 'PROCESSING_FAILED',
          error: 'Received unreadable video metadata from yt-dlp.',
        });
      }
    });
  });
}

export function buildDownloadFormatArg(requestedFormat: string | undefined): string {
  const cleaned = (requestedFormat || '').trim();
  if (!cleaned || cleaned === 'best') {
    return 'best[ext=mp4]/best';
  }
  if (isValidFormatId(cleaned)) {
    return cleaned;
  }
  return 'best[ext=mp4]/best';
}

export { YTDLP_BIN };
