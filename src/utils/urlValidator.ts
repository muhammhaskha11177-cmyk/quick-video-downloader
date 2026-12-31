import type { ErrorCode, PlatformId } from '../types/video';

const DIRECT_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.m4v'] as const;

export interface ClientUrlValidationResult {
  ok: true;
  normalizedUrl: string;
  platform: PlatformId | null;
  isDirectVideo: boolean;
}

export interface ClientUrlValidationFailure {
  ok: false;
  code: ErrorCode;
  message: string;
}

export function detectPlatformFromUrl(hostname: string): PlatformId | null {
  const host = hostname.toLowerCase().replace(/\.$/, '').replace(/^www\./, '').replace(/^m\./, '');
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) return 'TikTok';
  if (
    host === 'facebook.com' ||
    host.endsWith('.facebook.com') ||
    host === 'fb.watch' ||
    host === 'fb.com' ||
    host.endsWith('.fb.com')
  ) {
    return 'Facebook';
  }
  if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be') return 'YouTube';
  if (host === 'instagram.com' || host.endsWith('.instagram.com') || host === 'instagr.am') {
    return 'Instagram';
  }
  if (host === 'snapchat.com' || host.endsWith('.snapchat.com')) return 'Snapchat';
  return null;
}

export function detectPlatformFromInput(rawInput: string): PlatformId | null {
  const trimmed = (rawInput || '').trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  if (hasScheme && !/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(hasScheme ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return detectPlatformFromUrl(parsed.hostname);
  } catch {
    return null;
  }
}

export function isDirectVideoPathname(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  return DIRECT_VIDEO_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

export function validateVideoUrlClient(
  rawInput: string
): ClientUrlValidationResult | ClientUrlValidationFailure {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Please paste a video link into the input field first.',
    };
  }

  if (trimmed.length < 8 || trimmed.length > 2048 || /\s/.test(trimmed)) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Please enter a valid video URL (for example, https://www.tiktok.com/@username/video/...).',
    };
  }

  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  if (hasScheme && !/^https?:\/\//i.test(trimmed)) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Only standard https:// or http:// video links are supported.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(hasScheme ? trimmed : `https://${trimmed}`);
  } catch {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'That does not look like a valid web URL. Please check the link and try again.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Only standard https:// or http:// video links are supported.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Links containing embedded usernames or passwords are not permitted.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Private or local network URLs cannot be processed.',
    };
  }

  if (!host.includes('.')) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Please enter a complete web URL including the domain name.',
    };
  }

  const platform = detectPlatformFromUrl(parsed.hostname);
  const isDirectVideo = isDirectVideoPathname(parsed.pathname);

  if (!platform && !isDirectVideo) {
    return {
      ok: false,
      code: 'UNSUPPORTED_PLATFORM',
      message:
        'This platform is not supported. Supported platforms are TikTok, Facebook, YouTube, Instagram, Snapchat, and direct MP4/WebM video links.',
    };
  }

  return {
    ok: true,
    normalizedUrl: parsed.toString(),
    platform,
    isDirectVideo,
  };
}

export function formatBytes(bytes: number | null | undefined): string | null {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function getErrorHeading(code: ErrorCode): string {
  switch (code) {
    case 'INVALID_URL':
      return 'Invalid Video URL';
    case 'UNSUPPORTED_PLATFORM':
      return 'Unsupported Platform';
    case 'PRIVATE_OR_INACCESSIBLE':
      return 'Private or Inaccessible Content';
    case 'PROCESSING_FAILED':
      return 'Processing Failed';
    case 'NETWORK_ERROR':
      return 'Network Error';
    case 'DOWNLOAD_UNAVAILABLE':
      return 'Download Unavailable';
  }
}
