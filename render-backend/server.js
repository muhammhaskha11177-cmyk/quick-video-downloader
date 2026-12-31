import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const PORT = Number.parseInt(process.env.PORT || '10000', 10);
const YTDLP_BIN = (process.env.YTDLP_BIN || 'yt-dlp').trim() || 'yt-dlp';
const METADATA_TIMEOUT_MS = Math.min(
  Math.max(Number.parseInt(process.env.METADATA_TIMEOUT_MS || '30000', 10) || 30000, 5000),
  60000,
);
const DOWNLOAD_TIMEOUT_MS = Math.min(
  Math.max(Number.parseInt(process.env.DOWNLOAD_TIMEOUT_MS || '120000', 10) || 120000, 15000),
  300000,
);
const MAX_DOWNLOAD_SIZE_MB = Math.min(
  Math.max(Number.parseInt(process.env.MAX_DOWNLOAD_SIZE_MB || '200', 10) || 200, 10),
  1000,
);
const MAX_DOWNLOAD_BYTES = MAX_DOWNLOAD_SIZE_MB * 1024 * 1024;
const MAX_JSON_OUTPUT_BYTES = 8 * 1024 * 1024;
const MAX_STDERR_BYTES = 256 * 1024;
const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const FORMAT_ID_PATTERN = /^[A-Za-z0-9+_-]{1,32}$/;

const PLATFORM_DOMAINS = {
  youtube: [
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'music.youtube.com',
    'youtu.be',
    'youtube-nocookie.com',
  ],
  snapchat: [
    'snapchat.com',
    'www.snapchat.com',
    'story.snapchat.com',
    't.snapchat.com',
    'spotlight.snapchat.com',
  ],
  tiktok: [
    'tiktok.com',
    'www.tiktok.com',
    'm.tiktok.com',
    'vm.tiktok.com',
    'vt.tiktok.com',
  ],
  instagram: [
    'instagram.com',
    'www.instagram.com',
    'm.instagram.com',
    'instagr.am',
  ],
  facebook: [
    'facebook.com',
    'www.facebook.com',
    'm.facebook.com',
    'web.facebook.com',
    'fb.watch',
    'fb.com',
  ],
};

function matchesDomainList(hostname, domains) {
  const host = hostname.toLowerCase();
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

function isBlockedIpOrHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    const parts = host.split('.').map(Number);
    const [a, b] = parts;
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    ) {
      return true;
    }
  }

  if (ipVersion === 6) {
    if (
      host === '::' ||
      host === '::1' ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80') ||
      host.startsWith('::ffff:127.') ||
      host.startsWith('::ffff:10.') ||
      host.startsWith('::ffff:192.168.') ||
      host.startsWith('::ffff:169.254.')
    ) {
      return true;
    }
  }

  return false;
}

function validateVideoUrl(rawUrl) {
  if (typeof rawUrl !== 'string') {
    return { valid: false, error: 'Please provide a video URL.' };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    return { valid: false, error: 'Please enter a valid video URL.' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid URL format. Include https:// at the start.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only http:// and https:// links are allowed.' };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'URLs with embedded credentials are not allowed.' };
  }

  if (isBlockedIpOrHost(parsed.hostname)) {
    return { valid: false, error: 'That host is not allowed.' };
  }

  let platform = null;
  for (const [key, domains] of Object.entries(PLATFORM_DOMAINS)) {
    if (matchesDomainList(parsed.hostname, domains)) {
      platform = key;
      break;
    }
  }

  if (!platform) {
    return {
      valid: false,
      error: 'Unsupported platform. Paste a public link from YouTube, Snapchat, TikTok, Instagram, or Facebook.',
    };
  }

  parsed.hash = '';
  return { valid: true, platform, normalizedUrl: parsed.toString() };
}

function getYtDlpVersion() {
  try {
    const result = spawnSync(YTDLP_BIN, ['--version'], {
      shell: false,
      timeout: 5000,
      encoding: 'utf8',
    });
    if (result.status === 0 && typeof result.stdout === 'string') {
      const version = result.stdout.trim();
      return version || null;
    }
    return null;
  } catch {
    return null;
  }
}

let cachedVersion = undefined;
function probeYtDlp() {
  if (cachedVersion === undefined) {
    cachedVersion = getYtDlpVersion();
  }
  return {
    installed: Boolean(cachedVersion),
    version: cachedVersion || null,
  };
}

function decodeCookiesEnv(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') return null;
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  // Accept raw Netscape cookies text (including literal \n sequences)
  const normalizedRaw = trimmed.includes('\\n') && !trimmed.includes('\n')
    ? trimmed.replace(/\\n/g, '\n')
    : trimmed;

  if (
    normalizedRaw.includes('# Netscape HTTP Cookie File') ||
    normalizedRaw.includes('\t')
  ) {
    return normalizedRaw.endsWith('\n') ? normalizedRaw : `${normalizedRaw}\n`;
  }

  // Otherwise try base64-encoded Netscape cookies text
  try {
    const decoded = Buffer.from(trimmed, 'base64').toString('utf8');
    if (decoded.includes('# Netscape HTTP Cookie File') || decoded.includes('\t')) {
      return decoded.endsWith('\n') ? decoded : `${decoded}\n`;
    }
  } catch {
    // Ignore decode failure
  }

  return null;
}

async function createTempCookieFile(platform) {
  if (platform !== 'youtube') {
    return { filePath: null, cleanup: async () => {} };
  }

  const cookieText = decodeCookiesEnv(process.env.YOUTUBE_COOKIES);
  if (!cookieText) {
    return { filePath: null, cleanup: async () => {} };
  }

  const fileName = `qvd-yt-cookies-${crypto.randomUUID()}.txt`;
  const filePath = path.join(os.tmpdir(), fileName);
  await fs.writeFile(filePath, cookieText, { encoding: 'utf8', mode: 0o600 });

  let cleaned = false;
  const cleanup = async () => {
    if (cleaned) return;
    cleaned = true;
    await fs.unlink(filePath).catch(() => {});
  };

  return { filePath, cleanup };
}

function buildCommonYtDlpArgs(platform, cookieFilePath) {
  const args = [
    '--no-playlist',
    '--no-warnings',
    '--no-color',
    '--geo-bypass',
    '--user-agent',
    DEFAULT_USER_AGENT,
    '--add-header',
    'Accept-Language: en-US,en;q=0.9',
    '--add-header',
    'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  ];

  if (platform === 'youtube') {
    args.push('--extractor-args', 'youtube:player_client=android,web,tv_embedded');
    if (cookieFilePath) {
      args.push('--cookies', cookieFilePath);
    }
  } else if (platform === 'snapchat') {
    args.push('--add-header', 'Referer: https://www.snapchat.com/');
  }

  return args;
}

function classifyYtDlpError(platform, stderrText) {
  const text = (stderrText || '').toLowerCase();

  if (text.includes('drm') || text.includes('widevine') || text.includes('fairplay')) {
    return {
      status: 403,
      message: 'This video is DRM-protected and cannot be downloaded.',
    };
  }

  if (platform === 'snapchat') {
    if (
      text.includes('private') ||
      text.includes('login') ||
      text.includes('sign in') ||
      text.includes('401') ||
      text.includes('403') ||
      text.includes('unavailable') ||
      text.includes('not found') ||
      text.includes('no video formats found') ||
      text.includes('unable to extract')
    ) {
      return {
        status: 403,
        message: 'This Snapchat link is private',
      };
    }
  }

  if (platform === 'youtube') {
    if (
      text.includes('sign in to confirm') ||
      text.includes('not a bot') ||
      text.includes('bot') ||
      text.includes('captcha')
    ) {
      return {
        status: 403,
        message:
          'YouTube blocked this server with a bot check. Configure YOUTUBE_COOKIES in your Render environment variables (base64 or raw Netscape cookies.txt) and try again.',
      };
    }

    if (text.includes('http error 400') || text.includes('bad request') || text.includes('400')) {
      return {
        status: 400,
        message:
          'YouTube rejected this request (HTTP 400). Update yt-dlp to the latest version and add YOUTUBE_COOKIES in your Render environment variables if YouTube is blocking the server.',
      };
    }

    if (
      text.includes('private video') ||
      text.includes('members-only') ||
      text.includes('age-restricted') ||
      text.includes('sign in to confirm your age')
    ) {
      return {
        status: 403,
        message:
          'This YouTube video is private, members-only, or age-restricted and cannot be downloaded without authorized cookies.',
      };
    }
  }

  if (text.includes('http error 429') || text.includes('too many requests')) {
    return {
      status: 429,
      message: 'The platform temporarily rate-limited requests from this server. Please wait a moment and try again.',
    };
  }

  if (text.includes('private') || text.includes('login required')) {
    return {
      status: 403,
      message: 'This video is private or requires logging in to view.',
    };
  }

  return {
    status: 422,
    message: 'Could not retrieve this video. Verify the link is public and try again.',
  };
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function sanitizeFilename(rawTitle, ext = 'mp4') {
  const safeExt = /^[a-z0-9]{2,5}$/i.test(ext) ? ext.toLowerCase() : 'mp4';
  const cleaned = String(rawTitle || 'video')
    .replace(/[\r\n\t<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
  const base = cleaned || 'video';
  return `${base}.${safeExt}`;
}

function buildContentDisposition(filename) {
  const ascii = filename.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '');
  const encoded = encodeURIComponent(filename);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

function isValidFormatId(formatId) {
  if (!formatId || typeof formatId !== 'string') return false;
  return FORMAT_ID_PATTERN.test(formatId);
}

function buildDownloadFormatArg(requestedFormat) {
  if (!requestedFormat || requestedFormat === 'best') {
    return 'best[ext=mp4]/best';
  }
  if (requestedFormat === 'bestaudio') {
    return 'bestaudio[ext=m4a]/bestaudio/best';
  }
  if (!isValidFormatId(requestedFormat)) {
    return null;
  }
  return `${requestedFormat}/best[ext=mp4]/best`;
}

function parseInfoJson(platform, normalizedUrl, raw) {
  const title = (raw.title || raw.fulltitle || `${platform} video`).toString().slice(0, 200);
  const thumbnail =
    typeof raw.thumbnail === 'string' && /^https?:\/\//i.test(raw.thumbnail)
      ? raw.thumbnail
      : null;
  const durationSeconds = Number.isFinite(raw.duration) ? Number(raw.duration) : null;
  const duration = durationSeconds ? formatDuration(durationSeconds) : '';
  const author = (raw.uploader || raw.channel || raw.creator || '').toString().slice(0, 120) || null;

  const rawFormats = Array.isArray(raw.formats) ? raw.formats : [];
  const videoFormats = [];
  const audioFormats = [];
  const seenKeys = new Set();

  for (const fmt of rawFormats) {
    if (!fmt || typeof fmt !== 'object') continue;
    if (fmt.has_drm) continue;
    const formatId = typeof fmt.format_id === 'string' ? fmt.format_id : '';
    if (!isValidFormatId(formatId)) continue;

    const ext = typeof fmt.ext === 'string' ? fmt.ext.toLowerCase() : 'mp4';
    if (ext === 'mhtml' || ext === 'vtt' || ext === 'srt') continue;

    const hasVideo = fmt.vcodec && fmt.vcodec !== 'none';
    const hasAudio = fmt.acodec && fmt.acodec !== 'none';
    const sizeBytes = fmt.filesize || fmt.filesize_approx || null;

    if (hasVideo && hasAudio) {
      const height = Number.isFinite(fmt.height) ? Number(fmt.height) : 0;
      const quality = height > 0 ? `${height}p` : fmt.format_note || 'Standard';
      const dedupeKey = `v:${quality}:${ext}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      videoFormats.push({
        id: formatId,
        formatId,
        label: `${quality} ${ext.toUpperCase()}`,
        quality,
        container: ext.toUpperCase(),
        fileSize: formatBytes(sizeBytes),
        kind: 'video',
        sortHeight: height,
        isMp4: ext === 'mp4' ? 1 : 0,
      });
    } else if (!hasVideo && hasAudio && ['m4a', 'mp3', 'webm', 'opus', 'aac'].includes(ext)) {
      const abr = Number.isFinite(fmt.abr) ? Math.round(Number(fmt.abr)) : 0;
      const quality = abr > 0 ? `${abr} kbps` : 'Audio';
      const dedupeKey = `a:${quality}:${ext}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      audioFormats.push({
        id: formatId,
        formatId,
        label: `Audio ${ext.toUpperCase()}${abr > 0 ? ` (${abr} kbps)` : ''}`,
        quality,
        container: ext.toUpperCase(),
        fileSize: formatBytes(sizeBytes),
        kind: 'audio',
        sortAbr: abr,
      });
    }
  }

  videoFormats.sort((a, b) => b.sortHeight - a.sortHeight || b.isMp4 - a.isMp4);
  audioFormats.sort((a, b) => b.sortAbr - a.sortAbr);

  const formats = [
    ...videoFormats.slice(0, 6).map(({ sortHeight, isMp4, ...rest }) => rest),
    ...audioFormats.slice(0, 2).map(({ sortAbr, ...rest }) => rest),
  ];

  if (formats.length === 0 || !formats.some((f) => f.kind === 'video')) {
    formats.unshift({
      id: 'best',
      formatId: 'best',
      label: 'Best Quality MP4',
      quality: 'Best Available',
      container: 'MP4',
      fileSize: null,
      kind: 'video',
    });
  }

  return {
    ok: true,
    platform,
    normalizedUrl,
    url: normalizedUrl,
    title,
    thumbnail,
    thumbnailUrl: thumbnail,
    duration,
    durationSeconds,
    author,
    formats,
    downloadAvailable: true,
  };
}

function runYtDlpInfo(platform, normalizedUrl) {
  return new Promise(async (resolve, reject) => {
    const { filePath: cookieFilePath, cleanup } = await createTempCookieFile(platform);
    const args = [
      ...buildCommonYtDlpArgs(platform, cookieFilePath),
      '--dump-single-json',
      '--skip-download',
      '--',
      normalizedUrl,
    ];

    const child = spawn(YTDLP_BIN, args, {
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const stdoutChunks = [];
    const stderrChunks = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      cleanup().finally(() => {
        reject({ status: 504, message: 'Timed out while fetching video details. Please try again.' });
      });
    }, METADATA_TIMEOUT_MS);

    child.stdout.on('data', (chunk) => {
      stdoutBytes += chunk.length;
      if (stdoutBytes <= MAX_JSON_OUTPUT_BYTES) {
        stdoutChunks.push(chunk);
      } else if (!settled) {
        settled = true;
        clearTimeout(timer);
        child.kill('SIGKILL');
        cleanup().finally(() => {
          reject({ status: 502, message: 'Video metadata response was too large.' });
        });
      }
    });

    child.stderr.on('data', (chunk) => {
      stderrBytes += chunk.length;
      if (stderrBytes <= MAX_STDERR_BYTES) {
        stderrChunks.push(chunk);
      }
    });

    child.on('error', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup().finally(() => {
        reject({ status: 503, message: 'yt-dlp is not available on this server.' });
      });
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const stderrText = Buffer.concat(stderrChunks).toString('utf8');
      cleanup().finally(() => {
        if (code !== 0) {
          reject(classifyYtDlpError(platform, stderrText));
          return;
        }
        try {
          const parsedJson = JSON.parse(Buffer.concat(stdoutChunks).toString('utf8'));
          resolve(parseInfoJson(platform, normalizedUrl, parsedJson));
        } catch {
          reject({ status: 502, message: 'Received invalid metadata from yt-dlp.' });
        }
      });
    });
  });
}

// Simple bounded in-memory IP rate limiter
const rateBuckets = new Map();
function createRateLimiter({ windowMs, max }) {
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    let entry = rateBuckets.get(key);
    if (!entry || entry.resetAt <= now) {
      if (rateBuckets.size > 5000) {
        rateBuckets.clear();
      }
      entry = { count: 0, resetAt: now + windowMs };
      rateBuckets.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.status(429).json({
        ok: false,
        error: 'Too many requests. Please wait a minute and try again.',
      });
      return;
    }
    next();
  };
}

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : '*',
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept'],
    exposedHeaders: ['Content-Disposition', 'Content-Length', 'X-Suggested-Filename'],
    credentials: false,
    maxAge: 86400,
  }),
);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '16kb' }));

const infoLimiter = createRateLimiter({ windowMs: 60_000, max: 30 });
const downloadLimiter = createRateLimiter({ windowMs: 60_000, max: 20 });

app.get('/api/health', (_req, res) => {
  const ytdlp = probeYtDlp();
  res.json({
    ok: true,
    status: 'ok',
    ytdlpInstalled: ytdlp.installed,
    ytdlpVersion: ytdlp.version,
    cookiesConfigured: Boolean(decodeCookiesEnv(process.env.YOUTUBE_COOKIES)),
  });
});

app.post('/api/info', infoLimiter, async (req, res) => {
  const validation = validateVideoUrl(req.body?.url);
  if (!validation.valid) {
    res.status(400).json({ ok: false, error: validation.error });
    return;
  }

  const ytdlp = probeYtDlp();
  if (!ytdlp.installed) {
    res.status(503).json({
      ok: false,
      error: 'yt-dlp is not installed on this server. Deploy with the included Dockerfile on Render.',
    });
    return;
  }

  try {
    const info = await runYtDlpInfo(validation.platform, validation.normalizedUrl);
    res.json(info);
  } catch (err) {
    const status = Number.isInteger(err?.status) ? err.status : 500;
    const message =
      typeof err?.message === 'string'
        ? err.message
        : 'Unable to process this video URL right now.';
    res.status(status).json({ ok: false, error: message });
  }
});

app.get('/api/download', downloadLimiter, async (req, res) => {
  const validation = validateVideoUrl(typeof req.query.url === 'string' ? req.query.url : '');
  if (!validation.valid) {
    res.status(400).json({ ok: false, error: validation.error });
    return;
  }

  const requestedFormat =
    typeof req.query.format === 'string' ? req.query.format.trim() : 'best';
  const formatArg = buildDownloadFormatArg(requestedFormat);
  if (!formatArg) {
    res.status(400).json({ ok: false, error: 'Invalid format parameter.' });
    return;
  }

  const ytdlp = probeYtDlp();
  if (!ytdlp.installed) {
    res.status(503).json({
      ok: false,
      error: 'yt-dlp is not installed on this server. Deploy with the included Dockerfile on Render.',
    });
    return;
  }

  const isAudio = requestedFormat === 'bestaudio';
  const ext = isAudio ? 'm4a' : 'mp4';
  const requestedTitle =
    typeof req.query.title === 'string' && req.query.title.trim()
      ? req.query.title.trim()
      : `${validation.platform}-video`;
  const filename = sanitizeFilename(requestedTitle, ext);

  const { filePath: cookieFilePath, cleanup } = await createTempCookieFile(validation.platform);
  const args = [
    ...buildCommonYtDlpArgs(validation.platform, cookieFilePath),
    '-f',
    formatArg,
    '-o',
    '-',
    '--',
    validation.normalizedUrl,
  ];

  const child = spawn(YTDLP_BIN, args, {
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const stderrChunks = [];
  let stderrBytes = 0;
  let bytesSent = 0;
  let headersSent = false;
  let finished = false;

  const stopChild = () => {
    if (!child.killed) {
      child.kill('SIGKILL');
    }
  };

  const finalize = async () => {
    if (finished) return;
    finished = true;
    clearTimeout(timeoutId);
    await cleanup();
  };

  const timeoutId = setTimeout(() => {
    if (finished) return;
    stopChild();
    if (!headersSent && !res.headersSent) {
      res.status(504).json({ ok: false, error: 'Video download timed out.' });
    } else if (!res.writableEnded) {
      res.destroy();
    }
    void finalize();
  }, DOWNLOAD_TIMEOUT_MS);

  req.on('close', () => {
    if (!res.writableEnded) {
      stopChild();
      void finalize();
    }
  });

  child.stderr.on('data', (chunk) => {
    stderrBytes += chunk.length;
    if (stderrBytes <= MAX_STDERR_BYTES) {
      stderrChunks.push(chunk);
    }
  });

  child.stdout.on('data', (chunk) => {
    if (finished) return;

    bytesSent += chunk.length;
    if (bytesSent > MAX_DOWNLOAD_BYTES) {
      stopChild();
      if (!headersSent && !res.headersSent) {
        res.status(413).json({
          ok: false,
          error: `Video exceeds the maximum download size of ${MAX_DOWNLOAD_SIZE_MB} MB.`,
        });
      } else if (!res.writableEnded) {
        res.destroy();
      }
      void finalize();
      return;
    }

    if (!headersSent) {
      headersSent = true;
      res.status(200);
      res.setHeader('Content-Type', isAudio ? 'audio/mp4' : 'video/mp4');
      res.setHeader('Content-Disposition', buildContentDisposition(filename));
      res.setHeader('X-Suggested-Filename', encodeURIComponent(filename));
      res.setHeader('Cache-Control', 'no-store');
    }

    const canContinue = res.write(chunk);
    if (!canContinue) {
      child.stdout.pause();
      res.once('drain', () => {
        if (!finished) {
          child.stdout.resume();
        }
      });
    }
  });

  child.on('error', () => {
    if (finished) return;
    if (!headersSent && !res.headersSent) {
      res.status(503).json({ ok: false, error: 'Unable to start yt-dlp on this server.' });
    } else if (!res.writableEnded) {
      res.end();
    }
    void finalize();
  });

  child.on('close', (code) => {
    if (finished) return;
    if (code === 0 && bytesSent > 0) {
      if (!res.writableEnded) {
        res.end();
      }
      void finalize();
      return;
    }

    const stderrText = Buffer.concat(stderrChunks).toString('utf8');
    const classified = classifyYtDlpError(validation.platform, stderrText);
    if (!headersSent && !res.headersSent) {
      res.status(classified.status).json({ ok: false, error: classified.message });
    } else if (!res.writableEnded) {
      res.end();
    }
    void finalize();
  });
});

app.use((_req, res) => {
  res.status(404).json({ ok: false, error: 'Endpoint not found.' });
});

app.listen(PORT, '0.0.0.0', () => {
  const ytdlp = probeYtDlp();
  console.log(
    `Quick Video Downloader backend listening on port ${PORT} (yt-dlp: ${
      ytdlp.installed ? ytdlp.version : 'not installed'
    })`,
  );
});
