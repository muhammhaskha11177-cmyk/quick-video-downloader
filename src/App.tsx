import { useEffect, useRef, useState } from 'react';
import { FaqSection } from './components/FaqSection';
import { FeaturesSection } from './components/FeaturesSection';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroDownloader } from './components/HeroDownloader';
import { HowItWorks } from './components/HowItWorks';
import { InfoModal } from './components/InfoModal';
import { SupportedPlatforms } from './components/SupportedPlatforms';
import type {
  ActiveDownload,
  DownloaderError,
  DownloaderState,
  ErrorCode,
  FormatOption,
  InfoDialogType,
  PlatformId,
  VideoResult,
} from './types/video';
import { apiUrl } from './config/api';
import { detectPlatformFromInput, validateVideoUrlClient } from './utils/urlValidator';

const IN_MEMORY_PROGRESS_LIMIT_BYTES = 80 * 1024 * 1024; // 80 MB

function triggerNativeAnchorDownload(href: string, filename: string) {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document === 'undefined') return true;
    return document.documentElement.classList.contains('dark');
  });

  const [url, setUrl] = useState<string>('');
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformId | null>(null);
  const [downloaderState, setDownloaderState] = useState<DownloaderState>('empty');
  const [processingStage, setProcessingStage] = useState<string>(
    'Validating video URL and identifying platform...'
  );
  const [result, setResult] = useState<VideoResult | null>(null);
  const [activeDownload, setActiveDownload] = useState<ActiveDownload | null>(null);
  const [completedFilename, setCompletedFilename] = useState<string | null>(null);
  const [error, setError] = useState<DownloaderError | null>(null);
  const [openDialog, setOpenDialog] = useState<InfoDialogType>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const lookupAbortRef = useRef<AbortController | null>(null);
  const downloadAbortRef = useRef<AbortController | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const revokeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      lookupAbortRef.current?.abort();
      downloadAbortRef.current?.abort();
      if (revokeTimerRef.current !== null) {
        window.clearTimeout(revokeTimerRef.current);
      }
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
    };
  }, []);

  const cancelOngoingRequests = () => {
    lookupAbortRef.current?.abort();
    lookupAbortRef.current = null;
    downloadAbortRef.current?.abort();
    downloadAbortRef.current = null;
  };

  const handleToggleTheme = () => {
    const html = document.documentElement;
    html.classList.toggle('dark');
    const nextDark = html.classList.contains('dark');
    setIsDark(nextDark);
    try {
      localStorage.setItem('qvd-theme', nextDark ? 'dark' : 'light');
    } catch {
      // Ignore storage access errors
    }
  };

  const detectedPlatform = detectPlatformFromInput(url);

  const handleUrlChange = (value: string) => {
    setUrl(value);
    const livePlatform = detectPlatformFromInput(value);
    if (livePlatform) {
      setSelectedPlatform(livePlatform);
    }
    if (downloaderState === 'error' || downloaderState === 'completed') {
      setError(null);
      setCompletedFilename(null);
      setDownloaderState('empty');
    }
  };

  const handleReset = () => {
    cancelOngoingRequests();
    setUrl('');
    setResult(null);
    setActiveDownload(null);
    setCompletedFilename(null);
    setError(null);
    setSelectedPlatform(null);
    setDownloaderState('empty');
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  };

  const handleSelectPlatform = (platform: PlatformId, shouldScroll = false) => {
    setSelectedPlatform(platform);
    if (downloaderState === 'error' || downloaderState === 'completed') {
      setError(null);
      setCompletedFilename(null);
      setDownloaderState('empty');
    }
    if (shouldScroll) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      window.setTimeout(() => inputRef.current?.focus(), 250);
    } else {
      inputRef.current?.focus();
    }
  };

  const runLookup = async (overrideUrl?: string) => {
    const target = (overrideUrl ?? url).trim();

    cancelOngoingRequests();
    setError(null);
    setResult(null);
    setActiveDownload(null);
    setCompletedFilename(null);

    const validation = validateVideoUrlClient(target);
    if (!validation.ok) {
      setSelectedPlatform(null);
      setError({ code: validation.code, message: validation.message });
      setDownloaderState('error');
      return;
    }

    setSelectedPlatform(validation.platform);
    setProcessingStage(
      validation.isDirectVideo
        ? 'Checking direct video file details and available size...'
        : `Checking ${validation.platform ?? 'platform'} link and retrieving video details...`
    );
    setDownloaderState('processing');

    const controller = new AbortController();
    lookupAbortRef.current = controller;

    try {
      const useInfoEndpoint =
        Boolean(import.meta.env.VITE_API_URL) ||
        validation.platform === 'YouTube' ||
        validation.platform === 'Snapchat';

      const response = await fetch(
        apiUrl(useInfoEndpoint ? '/api/info' : '/api/process'),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: validation.normalizedUrl }),
          signal: controller.signal,
        }
      );

      let payload: Partial<VideoResult> & { error?: string; errorCode?: ErrorCode };
      try {
        payload = (await response.json()) as Partial<VideoResult> & {
          error?: string;
          errorCode?: ErrorCode;
        };
      } catch {
        setError({
          code: 'PROCESSING_FAILED',
          message: 'Received an unexpected response from the server. Please try again.',
        });
        setDownloaderState('error');
        return;
      }

      if (controller.signal.aborted) return;

      if (!response.ok) {
        setError({
          code: payload.errorCode ?? 'PROCESSING_FAILED',
          message:
            payload.error ||
            'Unable to process this video link right now. Please check the URL and try again.',
        });
        setDownloaderState('error');
        return;
      }

      const rawThumb =
        (payload as { thumbnail?: string | null }).thumbnail ?? payload.thumbnailUrl ?? null;

      const resolved: VideoResult = {
        platform: payload.platform ?? validation.platform ?? 'Direct Video',
        platformId: payload.platformId ?? validation.platform ?? null,
        url:
          (payload as { normalizedUrl?: string }).normalizedUrl ??
          payload.url ??
          validation.normalizedUrl,
        title: payload.title || 'Video',
        author: payload.author ?? null,
        duration: payload.duration ?? null,
        thumbnailUrl: rawThumb,
        isDirectVideo: Boolean(payload.isDirectVideo),
        isLiveMetadata: Boolean(payload.isLiveMetadata),
        metadataSource: payload.metadataSource ?? 'url_detected',
        downloadAvailable: Boolean(payload.downloadAvailable),
        unavailableReason: payload.unavailableReason ?? null,
        requiresConfiguration: Boolean(payload.requiresConfiguration),
        formats: Array.isArray(payload.formats) ? payload.formats : [],
      };

      setResult(resolved);
      if (resolved.platformId) {
        setSelectedPlatform(resolved.platformId);
      }
      setDownloaderState('ready');
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError({
        code: 'NETWORK_ERROR',
        message: 'Could not reach the server. Please check your internet connection and try again.',
      });
      setDownloaderState('error');
    } finally {
      if (lookupAbortRef.current === controller) {
        lookupAbortRef.current = null;
      }
    }
  };

  const handleCancelDownload = () => {
    downloadAbortRef.current?.abort();
    downloadAbortRef.current = null;
    setActiveDownload(null);
    setDownloaderState(result ? 'ready' : 'empty');
  };

  const handleDownloadFormat = async (format: FormatOption) => {
    const endpoint =
      format.formatId && result?.url
        ? apiUrl(
            `/api/download?url=${encodeURIComponent(result.url)}&format=${encodeURIComponent(
              format.formatId
            )}&title=${encodeURIComponent(result.title || 'video')}`
          )
        : apiUrl(`/api/download?token=${encodeURIComponent(format.downloadToken)}`);
    const fallbackName = format.suggestedFilename || `quick-video.${format.extension}`;

    // For very large files (> 80 MB), stream straight through the browser's native download manager
    if (format.sizeBytes !== null && format.sizeBytes > IN_MEMORY_PROGRESS_LIMIT_BYTES) {
      triggerNativeAnchorDownload(endpoint, fallbackName);
      setCompletedFilename(fallbackName);
      setDownloaderState('completed');
      return;
    }

    downloadAbortRef.current?.abort();
    const controller = new AbortController();
    downloadAbortRef.current = controller;

    setError(null);
    setCompletedFilename(null);
    setActiveDownload({
      format,
      progressPercent: format.sizeBytes ? 0 : null,
      receivedBytes: 0,
      totalBytes: format.sizeBytes,
      filename: fallbackName,
    });
    setDownloaderState('downloading');

    try {
      const response = await fetch(endpoint, {
        method: 'GET',
        signal: controller.signal,
      });

      if (!response.ok) {
        let errorCode: ErrorCode = 'DOWNLOAD_UNAVAILABLE';
        let message = 'The video download could not be started. Please process the link again.';
        try {
          const errBody = (await response.json()) as { errorCode?: ErrorCode; error?: string };
          if (errBody.errorCode) errorCode = errBody.errorCode;
          if (errBody.error) message = errBody.error;
        } catch {
          // keep default message
        }
        setActiveDownload(null);
        setError({ code: errorCode, message });
        setDownloaderState('error');
        return;
      }

      const headerFilename = response.headers.get('X-Suggested-Filename');
      let resolvedFilename = fallbackName;
      if (headerFilename) {
        try {
          resolvedFilename = decodeURIComponent(headerFilename);
        } catch {
          resolvedFilename = headerFilename;
        }
      }

      const contentLengthHeader = response.headers.get('Content-Length');
      const totalBytes =
        contentLengthHeader && Number(contentLengthHeader) > 0
          ? Number(contentLengthHeader)
          : format.sizeBytes;

      if (!response.body) {
        triggerNativeAnchorDownload(endpoint, resolvedFilename);
        setActiveDownload(null);
        setCompletedFilename(resolvedFilename);
        setDownloaderState('completed');
        return;
      }

      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let receivedBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          receivedBytes += value.byteLength;
          const progressPercent =
            totalBytes && totalBytes > 0
              ? Math.min(99, Math.round((receivedBytes / totalBytes) * 100))
              : null;
          setActiveDownload({
            format,
            progressPercent,
            receivedBytes,
            totalBytes,
            filename: resolvedFilename,
          });
        }
      }

      if (controller.signal.aborted) return;

      const mimeType = response.headers.get('Content-Type') || `video/${format.extension}`;
      const blob = new Blob(chunks as BlobPart[], { type: mimeType });

      if (revokeTimerRef.current !== null) {
        window.clearTimeout(revokeTimerRef.current);
      }
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }

      const objectUrl = URL.createObjectURL(blob);
      blobUrlRef.current = objectUrl;
      triggerNativeAnchorDownload(objectUrl, resolvedFilename);

      revokeTimerRef.current = window.setTimeout(() => {
        if (blobUrlRef.current === objectUrl) {
          URL.revokeObjectURL(objectUrl);
          blobUrlRef.current = null;
        }
      }, 2000);

      setActiveDownload(null);
      setCompletedFilename(resolvedFilename);
      setDownloaderState('completed');
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setActiveDownload(null);
      setError({
        code: 'NETWORK_ERROR',
        message: 'The download was interrupted due to a network error. Please try again.',
      });
      setDownloaderState('error');
    } finally {
      if (downloadAbortRef.current === controller) {
        downloadAbortRef.current = null;
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header isDark={isDark} onToggleTheme={handleToggleTheme} />

      <main className="flex-1">
        <HeroDownloader
          url={url}
          onUrlChange={handleUrlChange}
          selectedPlatform={selectedPlatform}
          detectedPlatform={detectedPlatform}
          state={downloaderState}
          processingStage={processingStage}
          result={result}
          activeDownload={activeDownload}
          completedFilename={completedFilename}
          error={error}
          onSubmitLookup={(target) => void runLookup(target)}
          onSelectPlatform={(platform) => handleSelectPlatform(platform, false)}
          onDownloadFormat={(format) => void handleDownloadFormat(format)}
          onCancelDownload={handleCancelDownload}
          onReset={handleReset}
          inputRef={inputRef}
        />

        <SupportedPlatforms
          selectedPlatform={selectedPlatform}
          onSelectPlatform={(platform) => handleSelectPlatform(platform, true)}
        />

        <HowItWorks />

        <FeaturesSection />

        <FaqSection />
      </main>

      <Footer onOpenDialog={setOpenDialog} />

      <InfoModal dialog={openDialog} onClose={() => setOpenDialog(null)} />
    </div>
  );
}
