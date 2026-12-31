import crypto from 'node:crypto';

export interface DownloadTokenPayload {
  url: string;
  filename: string;
  extension: string;
  contentType?: string;
  exp: number;
}

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const envSecret = process.env.DOWNLOAD_TOKEN_SECRET?.trim();
  return envSecret && envSecret.length >= 16 ? envSecret : EPHEMERAL_SECRET;
}

const DEFAULT_TTL_SECONDS = 15 * 60; // 15 minutes

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLength), 'base64').toString('utf8');
}

function sign(data: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(data)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function createDownloadToken(
  payload: Omit<DownloadTokenPayload, 'exp'>,
  ttlSeconds: number = DEFAULT_TTL_SECONDS
): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const fullPayload: DownloadTokenPayload = { ...payload, exp };
  const encodedPayload = base64UrlEncode(JSON.stringify(fullPayload));
  const signature = sign(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export function verifyDownloadToken(token: string): DownloadTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) return null;

  const expectedSignature = sign(encodedPayload);
  const a = Buffer.from(providedSignature, 'utf8');
  const b = Buffer.from(expectedSignature, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(base64UrlDecode(encodedPayload));
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) return null;
  const record = parsed as Partial<DownloadTokenPayload>;
  if (
    typeof record.url !== 'string' ||
    typeof record.filename !== 'string' ||
    typeof record.extension !== 'string' ||
    typeof record.exp !== 'number'
  ) {
    return null;
  }

  if (record.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }

  if (!/^https?:\/\//i.test(record.url)) {
    return null;
  }

  return {
    url: record.url,
    filename: record.filename,
    extension: record.extension,
    contentType: typeof record.contentType === 'string' ? record.contentType : undefined,
    exp: record.exp,
  };
}
