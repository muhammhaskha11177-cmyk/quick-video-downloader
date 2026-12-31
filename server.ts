import express from 'express';
import cors from 'cors';
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { verifyDownloadToken } from './server/downloadTokens';
import { getCapabilities, processVideoTarget } from './server/providers';
import {
  buildCommonYtDlpArgs,
  buildDownloadFormatArg,
  classifyYtDlpError,
  createTempCookieFile,
  fetchYtDlpInfo,
  getYtDlpVersion,
  isYtDlpInstalled,
  YTDLP_BIN,
} from './server/ytdlpService';
import {
  buildContentDisposition,
  parseAndValidateInputUrl,
  safeFetchWithRedirects,
  sanitizeFilename,
} from './server/urlSecurity';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_DOWNLOAD_SIZE_MB = Math.max(1, Math.min(2048, Number(process.env.MAX_DOWNLOAD_SIZE_MB) || 200));
const MAX_DOWNLOAD_SIZE_BYTES = MAX_DOWNLOAD_SIZE_MB * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = Math.max(5000, Number(process.env.DOWNLOAD_TIMEOUT_MS) || 60000);

interface RateBucket {
  count: number;
  resetAt: number;
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, RateBucket>();

  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip =
      (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const now = Date.now();

    // Opportunistic pruning if map grows large
    if (buckets.size > 1000) {
      for (const [key, bucket] of buckets) {
        if (bucket.resetAt <= now) buckets.delete(key);
      }
    }

    const current = buckets.get(ip);
    if (!current || current.resetAt <= now) {
      buckets.set(ip, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (current.count >= maxRequests) {
      res.status(429).json({
        errorCode: 'PROCESSING_FAILED',
        error: 'Too many requests in a short time. Please wait a moment and try again.',
      });
      return;
    }

    current.count += 1;
    next();
  };
}

function isSafeDownloadMime(contentType: string): boolean {
  const mime = contentType.split(';')[0].trim().toLowerCase();
  if (!mime) return true; // allow missing Content-Type only when extension is already sanitized
  if (mime.startsWith('video/') || mime.startsWith('audio/')) return true;
  if (mime === 'application/octet-stream' || mime === 'binary/octet-stream') return true;
  return false;
}

function getFallbackMimeForExtension(ext: string): string {
  switch (ext.toLowerCase()) {
    case 'mp4':
      return 'video/mp4';
    case 'webm':
      return 'video/webm';
    case 'mov':
      return 'video/quicktime';
    case 'm4v':
      return 'video/x-m4v';
    case 'mp3':
      return 'audio/mpeg';
    case 'm4a':
      return 'audio/mp4';
    case 'ogg':
      return 'audio/ogg';
    default:
      return 'application/octet-stream';
  }
}

async function handleProcessVideo(req: express.Request, res: express.Response) {
  const validation = parseAndValidateInputUrl(req.body?.url);
  if (!validation.ok) {
    const errorCode =
      validation.code === 'SSRF_BLOCKED' ? 'INVALID_URL' : validation.code;
    res.status(400).json({
      errorCode,
      error: validation.message,
    });
    return;
  }

  try {
    const outcome = await processVideoTarget(validation.target);
    if (!outcome.ok) {
      res.status(outcome.status).json({
        errorCode: outcome.errorCode,
        error: outcome.error,
      });
      return;
    }

    res.json({
      platform: outcome.platform,
      platformId: outcome.platformId,
      normalizedUrl: outcome.normalizedUrl,
      title: outcome.title,
      author: outcome.author,
      duration: outcome.duration,
      thumbnailUrl: outcome.thumbnailUrl,
      isDirectVideo: outcome.isDirectVideo,
      isLiveMetadata: outcome.metadataSource !== 'url_detected',
      metadataSource: outcome.metadataSource,
      downloadAvailable: outcome.downloadAvailable,
      unavailableReason: outcome.unavailableReason,
      requiresConfiguration: outcome.requiresConfiguration,
      formats: outcome.formats,
    });
  } catch {
    res.status(500).json({
      errorCode: 'PROCESSING_FAILED',
      error: 'An unexpected error occurred while processing this video link. Please try again.',
    });
  }
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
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
    })
  );

  app.use(express.json({ limit: '16kb' }));

  // Basic security headers on API routes
  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      ytdlpInstalled: isYtDlpInstalled(),
      ytdlpVersion: getYtDlpVersion(),
    });
  });

  app.get('/api/capabilities', (_req, res) => {
    res.json({
      ...getCapabilities(),
      ytdlpInstalled: isYtDlpInstalled(),
    });
  });

  const processLimiter = createRateLimiter(30, 60_000);
  const downloadLimiter = createRateLimiter(20, 60_000);

  app.post('/api/process', processLimiter, handleProcessVideo);
  app.post('/api/metadata', processLimiter, handleProcessVideo);

  // Real yt-dlp metadata route: POST /api/info -> { title, thumbnail, duration, formats, ... }
  app.post('/api/info', processLimiter, async (req, res) => {
    const validation = parseAndValidateInputUrl(req.body?.url);
    if (!validation.ok) {
      const errorCode = validation.code === 'SSRF_BLOCKED' ? 'INVALID_URL' : validation.code;
      res.status(400).json({ errorCode, error: validation.message });
      return;
    }

    const { target } = validation;
    if (target.isDirectVideo) {
      await handleProcessVideo(req, res);
      return;
    }

    const platform = target.platform;
    if (!platform) {
      res.status(400).json({
        errorCode: 'UNSUPPORTED_PLATFORM',
        error:
          'This platform is not supported. Please paste a public video link from TikTok, Facebook, YouTube, Instagram, Snapchat, or a direct MP4/WebM video URL.',
      });
      return;
    }

    // Use real yt-dlp when installed (primary path for YouTube & Snapchat, and any supported link)
    if (isYtDlpInstalled()) {
      try {
        const info = await fetchYtDlpInfo(platform, target.normalizedUrl);
        if (!info.ok) {
          res.status(info.status).json({
            errorCode: info.errorCode,
            error: info.error,
            requiresCookies: Boolean(info.requiresCookies),
          });
          return;
        }
        res.json({
          platform: info.platform,
          platformId: info.platformId,
          normalizedUrl: info.normalizedUrl,
          title: info.title,
          author: info.author,
          duration: info.duration,
          durationSeconds: info.durationSeconds,
          thumbnail: info.thumbnailUrl,
          thumbnailUrl: info.thumbnailUrl,
          isDirectVideo: false,
          isLiveMetadata: true,
          metadataSource: 'authorized_processor',
          downloadAvailable: info.formats.length > 0,
          unavailableReason: null,
          requiresConfiguration: false,
          formats: info.formats,
        });
        return;
      } catch {
        res.status(500).json({
          errorCode: 'PROCESSING_FAILED',
          error: 'An unexpected error occurred while running yt-dlp.',
        });
        return;
      }
    }

    // When yt-dlp is not installed on this host, keep TikTok/Instagram/Facebook/YouTube fallback working
    await handleProcessVideo(req, res);
  });

  const handleYtDlpDownload = (req: express.Request, res: express.Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const requestedFormat = typeof req.query.format === 'string' ? req.query.format : '';
    const rawTitle = typeof req.query.title === 'string' ? req.query.title : '';

    const validation = parseAndValidateInputUrl(rawUrl);
    if (!validation.ok) {
      const errorCode = validation.code === 'SSRF_BLOCKED' ? 'INVALID_URL' : validation.code;
      res.status(400).json({ errorCode, error: validation.message });
      return;
    }

    const platform = validation.target.platform;
    if (!isYtDlpInstalled()) {
      res.status(503).json({
        errorCode: 'DOWNLOAD_UNAVAILABLE',
        error:
          'yt-dlp is not installed on this server. Deploy the included render-backend on Render.com and set VITE_API_URL to enable direct YouTube and Snapchat downloads.',
      });
      return;
    }

    const formatArg = buildDownloadFormatArg(requestedFormat);
    const ext = requestedFormat.toLowerCase().includes('m4a')
      ? 'm4a'
      : requestedFormat.toLowerCase().includes('mp3')
        ? 'mp3'
        : requestedFormat.toLowerCase().includes('webm')
          ? 'webm'
          : 'mp4';
    const safeFilename = sanitizeFilename(
      rawTitle || `${platform || 'video'}-download`,
      ext
    );

    const cookieFile = createTempCookieFile(platform);
    const args = [
      ...buildCommonYtDlpArgs(platform, cookieFile?.filePath ?? null),
      '-f',
      formatArg,
      '-o',
      '-',
      '--',
      validation.target.normalizedUrl,
    ];

    const proc = spawn(YTDLP_BIN, args, {
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderr = '';
    let headersSent = false;
    let bytesStreamed = 0;
    let finished = false;

    const cleanup = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      cookieFile?.cleanup();
    };

    const timeout = setTimeout(() => {
      if (!proc.killed) proc.kill('SIGKILL');
      if (!res.headersSent) {
        res.status(504).json({
          errorCode: 'NETWORK_ERROR',
          error: 'Video download timed out. Please try again.',
        });
      } else {
        res.destroy();
      }
      cleanup();
    }, DOWNLOAD_TIMEOUT_MS);

    const sendStreamHeaders = () => {
      if (headersSent || res.headersSent) return;
      headersSent = true;
      res.setHeader('Content-Type', getFallbackMimeForExtension(ext));
      res.setHeader('Content-Disposition', buildContentDisposition(safeFilename));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Suggested-Filename', encodeURIComponent(safeFilename));
    };

    proc.stdout.on('data', (chunk: Buffer) => {
      sendStreamHeaders();
      bytesStreamed += chunk.length;
      if (bytesStreamed > MAX_DOWNLOAD_SIZE_BYTES) {
        if (!proc.killed) proc.kill('SIGKILL');
        res.destroy();
        cleanup();
        return;
      }
      if (!res.write(chunk)) {
        proc.stdout.pause();
        res.once('drain', () => proc.stdout.resume());
      }
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 64 * 1024) {
        stderr += chunk.toString('utf8');
      }
    });

    proc.on('error', () => {
      if (!res.headersSent) {
        res.status(503).json({
          errorCode: 'DOWNLOAD_UNAVAILABLE',
          error: 'Could not launch yt-dlp on the server.',
        });
      }
      cleanup();
    });

    proc.on('close', (code) => {
      cleanup();
      if (code !== 0 && !headersSent && !res.headersSent) {
        const classified = classifyYtDlpError(platform, stderr);
        res.status(classified.status).json({
          errorCode: classified.errorCode,
          error: classified.error,
          requiresCookies: Boolean(classified.requiresCookies),
        });
        return;
      }
      if (!res.writableEnded) {
        res.end();
      }
    });

    req.on('close', () => {
      if (!res.writableEnded && !proc.killed) {
        proc.kill('SIGKILL');
      }
      cleanup();
    });
  };

  const handleSignedDownload = async (req: express.Request, res: express.Response) => {
    if (typeof req.query.url === 'string' && req.query.url.trim().length > 0 && !req.query.token) {
      handleYtDlpDownload(req, res);
      return;
    }
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const payload = verifyDownloadToken(token);
    if (!payload) {
      res.status(403).json({
        errorCode: 'DOWNLOAD_UNAVAILABLE',
        error: 'This download link is invalid or has expired. Please process the video URL again.',
      });
      return;
    }

    const safeFilename = sanitizeFilename(payload.filename, payload.extension);

    if (!/^https?:\/\//i.test(payload.url)) {
      res.status(400).json({
        errorCode: 'INVALID_URL',
        error: 'Unsupported download destination.',
      });
      return;
    }

    const abortController = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    let upstream: Response;
    try {
      const result = await safeFetchWithRedirects(
        payload.url,
        {
          method: 'GET',
          headers: {
            'User-Agent': 'QuickVideoDownloader/1.0',
            Accept: 'video/*,audio/*,application/octet-stream,*/*;q=0.5',
          },
          signal: abortController.signal,
        },
        { timeoutMs: DOWNLOAD_TIMEOUT_MS, maxRedirects: 5 }
      );
      upstream = result.response;
    } catch (err) {
      if (abortController.signal.aborted) return;
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('SSRF_BLOCKED')) {
        res.status(400).json({
          errorCode: 'INVALID_URL',
          error: 'Download blocked because the destination address is restricted.',
        });
        return;
      }
      res.status(502).json({
        errorCode: 'NETWORK_ERROR',
        error: 'Failed to connect to the video source for download. Please try again.',
      });
      return;
    }

    if (upstream.status === 401 || upstream.status === 403) {
      await upstream.body?.cancel().catch(() => {});
      res.status(403).json({
        errorCode: 'PRIVATE_OR_INACCESSIBLE',
        error: 'The source server denied access to this video file.',
      });
      return;
    }

    if (!upstream.ok || !upstream.body) {
      await upstream.body?.cancel().catch(() => {});
      res.status(502).json({
        errorCode: 'DOWNLOAD_UNAVAILABLE',
        error: `The video file could not be downloaded (HTTP ${upstream.status}).`,
      });
      return;
    }

    const upstreamContentType = upstream.headers.get('content-type') || '';
    if (upstreamContentType && !isSafeDownloadMime(upstreamContentType)) {
      await upstream.body.cancel().catch(() => {});
      res.status(415).json({
        errorCode: 'DOWNLOAD_UNAVAILABLE',
        error: 'The remote server did not return a valid video or audio file.',
      });
      return;
    }

    const contentLengthHeader = upstream.headers.get('content-length');
    const contentLength = contentLengthHeader ? Number(contentLengthHeader) : null;
    if (contentLength !== null && Number.isFinite(contentLength) && contentLength > MAX_DOWNLOAD_SIZE_BYTES) {
      await upstream.body.cancel().catch(() => {});
      res.status(413).json({
        errorCode: 'DOWNLOAD_UNAVAILABLE',
        error: `This file exceeds the server's ${MAX_DOWNLOAD_SIZE_MB} MB download limit.`,
      });
      return;
    }

    const mimeToSend =
      upstreamContentType && isSafeDownloadMime(upstreamContentType)
        ? upstreamContentType.split(';')[0].trim()
        : getFallbackMimeForExtension(payload.extension);

    res.setHeader('Content-Type', mimeToSend);
    res.setHeader('Content-Disposition', buildContentDisposition(safeFilename));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Suggested-Filename', encodeURIComponent(safeFilename));
    if (contentLength !== null && Number.isFinite(contentLength) && contentLength > 0) {
      res.setHeader('Content-Length', String(contentLength));
    }

    let bytesStreamed = 0;
    const nodeStream = Readable.fromWeb(upstream.body as unknown as NodeWebReadableStream<Uint8Array>);

    nodeStream.on('data', (chunk: Buffer) => {
      bytesStreamed += chunk.length;
      if (bytesStreamed > MAX_DOWNLOAD_SIZE_BYTES) {
        nodeStream.destroy(new Error('SIZE_LIMIT_EXCEEDED'));
      }
    });

    nodeStream.on('error', () => {
      if (!res.headersSent) {
        res.status(502).json({
          errorCode: 'NETWORK_ERROR',
          error: 'The video download stream was interrupted.',
        });
      } else {
        res.destroy();
      }
    });

    res.on('close', () => {
      if (!nodeStream.destroyed) {
        nodeStream.destroy();
      }
    });

    nodeStream.pipe(res);
  };

  app.get('/api/download', downloadLimiter, handleSignedDownload);

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Quick Video Downloader listening on http://localhost:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
