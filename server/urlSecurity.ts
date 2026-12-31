import dns from 'node:dns/promises';
import net from 'node:net';

export type PlatformId = 'TikTok' | 'Facebook' | 'YouTube' | 'Instagram' | 'Snapchat';
export type SourceKind = PlatformId | 'DirectVideo';

export interface ParsedTarget {
  normalizedUrl: string;
  parsedUrl: URL;
  platform: PlatformId | null;
  isDirectVideo: boolean;
  directExtension: string | null;
}

export type ValidationErrorCode =
  | 'INVALID_URL'
  | 'UNSUPPORTED_PLATFORM'
  | 'SSRF_BLOCKED';

export interface ValidationFailure {
  ok: false;
  code: ValidationErrorCode;
  message: string;
}

export interface ValidationSuccess {
  ok: true;
  target: ParsedTarget;
}

const DIRECT_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.m4v'] as const;

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
  'ip6-localhost',
  'ip6-loopback',
]);

export function detectPlatformFromHost(hostname: string): PlatformId | null {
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
  if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be') {
    return 'YouTube';
  }
  if (
    host === 'instagram.com' ||
    host.endsWith('.instagram.com') ||
    host === 'instagr.am'
  ) {
    return 'Instagram';
  }
  if (host === 'snapchat.com' || host.endsWith('.snapchat.com')) return 'Snapchat';
  return null;
}

export function getDirectVideoExtension(pathname: string): string | null {
  const lower = pathname.toLowerCase();
  for (const ext of DIRECT_VIDEO_EXTENSIONS) {
    if (lower.endsWith(ext)) {
      return ext.slice(1);
    }
  }
  return null;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  const version = net.isIP(ip);
  if (version === 0) {
    return true;
  }

  if (version === 6) {
    // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1 or ::ffff:7f00:1
    const v4MappedDotted = ip.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (v4MappedDotted) {
      return isPrivateOrReservedIp(v4MappedDotted[1]);
    }
    const v4MappedHex = ip.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
    if (v4MappedHex) {
      const hi = parseInt(v4MappedHex[1], 16);
      const lo = parseInt(v4MappedHex[2], 16);
      const dotted = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateOrReservedIp(dotted);
    }

    if (ip === '::' || ip === '::1') return true;
    // Expand abbreviated IPv6 to check leading hextet cleanly
    const expanded = expandIpv6FirstHextet(ip);
    if (expanded === null) return true;
    // fc00::/7 (unique local)
    if ((expanded & 0xfe00) === 0xfc00) return true;
    // fe80::/10 (link-local)
    if ((expanded & 0xffc0) === 0xfe80) return true;
    // ff00::/8 (multicast)
    if ((expanded & 0xff00) === 0xff00) return true;
    // 2001:db8::/32 (documentation)
    if (ip.startsWith('2001:db8:') || ip.startsWith('2001:0db8:')) return true;
    return false;
  }

  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;

  if (a === 0) return true; // 0.0.0.0/8 "this network"
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 IETF protocol
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 TEST-NET-3
  if (a >= 224) return true; // multicast & reserved (224.0.0.0/4, 240.0.0.0/4)

  return false;
}

function expandIpv6FirstHextet(ip: string): number | null {
  if (ip.startsWith('::')) return 0;
  const first = ip.split(':')[0];
  if (!first) return 0;
  const val = parseInt(first, 16);
  return Number.isNaN(val) ? null : val;
}

export function isBlockedHostname(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '');
  if (!clean) return true;
  if (BLOCKED_HOSTNAMES.has(clean)) return true;
  if (
    clean.endsWith('.localhost') ||
    clean.endsWith('.local') ||
    clean.endsWith('.internal') ||
    clean.endsWith('.arpa')
  ) {
    return true;
  }
  if (net.isIP(clean) !== 0) {
    return isPrivateOrReservedIp(clean);
  }
  return false;
}

export function parseAndValidateInputUrl(rawInput: unknown): ValidationSuccess | ValidationFailure {
  if (typeof rawInput !== 'string') {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Please paste a valid video URL to get started.',
    };
  }

  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length < 8 || trimmed.length > 2048) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Please enter a valid video URL starting with https://.',
    };
  }

  // Reject whitespace or dangerous non-http(s) schemes explicitly before normalizing
  if (/\s/.test(trimmed)) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'The URL contains invalid spaces. Please paste a single video link.',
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

  let parsedUrl: URL;
  try {
    const candidate = hasScheme ? trimmed : `https://${trimmed}`;
    parsedUrl = new URL(candidate);
  } catch {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Please enter a valid web URL (for example, https://www.tiktok.com/@username/video/...).',
    };
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Only standard https:// or http:// video links are supported.',
    };
  }

  if (parsedUrl.username || parsedUrl.password) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Links containing embedded usernames or passwords are not permitted.',
    };
  }

  if (isBlockedHostname(parsedUrl.hostname)) {
    return {
      ok: false,
      code: 'SSRF_BLOCKED',
      message: 'Private, local, or restricted network addresses cannot be accessed.',
    };
  }

  if (!parsedUrl.hostname || (!parsedUrl.hostname.includes('.') && net.isIP(parsedUrl.hostname) === 0)) {
    return {
      ok: false,
      code: 'INVALID_URL',
      message: 'Please enter a complete website link including its domain name.',
    };
  }

  const platform = detectPlatformFromHost(parsedUrl.hostname);
  const directExtension = getDirectVideoExtension(parsedUrl.pathname);

  if (!platform && !directExtension) {
    return {
      ok: false,
      code: 'UNSUPPORTED_PLATFORM',
      message:
        'This platform is not supported. Please paste a public video link from TikTok, Facebook, YouTube, Instagram, Snapchat, or a direct MP4/WebM video URL.',
    };
  }

  return {
    ok: true,
    target: {
      normalizedUrl: parsedUrl.toString(),
      parsedUrl,
      platform,
      isDirectVideo: Boolean(directExtension),
      directExtension,
    },
  };
}

export async function assertSafeRemoteUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('SSRF_BLOCKED: Invalid URL.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('SSRF_BLOCKED: Only http and https protocols are allowed.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('SSRF_BLOCKED: Embedded credentials are not allowed.');
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (isBlockedHostname(host)) {
    throw new Error('SSRF_BLOCKED: Host is private or restricted.');
  }

  if (net.isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('SSRF_BLOCKED: IP address is private or restricted.');
    }
    return parsed;
  }

  let records: { address: string; family: number }[];
  try {
    records = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error('DNS_ERROR: Could not resolve the remote host.');
  }

  if (!records || records.length === 0) {
    throw new Error('DNS_ERROR: Remote host resolved to no addresses.');
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('SSRF_BLOCKED: Remote host resolves to a private or restricted IP address.');
    }
  }

  return parsed;
}

export async function safeFetchWithRedirects(
  initialUrl: string,
  init: RequestInit = {},
  options: { timeoutMs?: number; maxRedirects?: number } = {}
): Promise<{ response: Response; finalUrl: string }> {
  const timeoutMs = options.timeoutMs ?? 8000;
  const maxRedirects = options.maxRedirects ?? 5;
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertSafeRemoteUrl(currentUrl);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('Request timed out')), timeoutMs);
    const parentSignal = init.signal;
    const onParentAbort = () => controller.abort(parentSignal?.reason);
    if (parentSignal) {
      if (parentSignal.aborted) {
        clearTimeout(timer);
        throw new Error('Request aborted');
      }
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }

    let response: Response;
    try {
      response = await fetch(currentUrl, {
        ...init,
        redirect: 'manual',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
      if (parentSignal) {
        parentSignal.removeEventListener('abort', onParentAbort);
      }
    }

    const isRedirect =
      response.status === 301 ||
      response.status === 302 ||
      response.status === 303 ||
      response.status === 307 ||
      response.status === 308;

    if (!isRedirect) {
      return { response, finalUrl: currentUrl };
    }

    const location = response.headers.get('location');
    if (!location) {
      return { response, finalUrl: currentUrl };
    }

    // Cancel unread redirect body
    try {
      await response.body?.cancel();
    } catch {
      // Ignore cancel error
    }

    if (hop === maxRedirects) {
      throw new Error('TOO_MANY_REDIRECTS: The remote server redirected too many times.');
    }

    currentUrl = new URL(location, currentUrl).toString();
  }

  throw new Error('TOO_MANY_REDIRECTS: Exceeded redirect limit.');
}

export function isSafeHttpsImageUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('https://')) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (isBlockedHostname(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeFilename(rawName: string, extension: string): string {
  const safeExt = (extension || 'mp4')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 8) || 'mp4';

  const base = rawName
    // Strip path segments if any
    .replace(/^.*[\\/]/, '')
    // Remove control characters
    .replace(/[\u0000-\u001f\u007f]/g, '')
    // Remove Windows/POSIX invalid filename characters
    .replace(/[<>:"/\\|?*]/g, ' ')
    // Remove trailing extension if caller included it
    .replace(new RegExp(`\\.${safeExt}$`, 'i'), '')
    .replace(/\s+/g, ' ')
    .trim()
    // Avoid leading dots (hidden files or ..)
    .replace(/^\.+/, '')
    .slice(0, 120)
    .trim();

  const finalBase = base || 'quick-video-download';
  return `${finalBase}.${safeExt}`;
}

export function buildContentDisposition(filename: string): string {
  const asciiFallback = filename
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\;]/g, '_')
    .trim() || 'video.mp4';
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (ch) => '%' + ch.charCodeAt(0).toString(16).toUpperCase()
  );
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}
