import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  Info,
  Music,
  RefreshCw,
  RotateCcw,
  X,
} from 'lucide-react';
import type {
  ActiveDownload,
  DownloaderError,
  DownloaderState,
  FormatOption,
  VideoResult,
} from '../types/video';
import { formatBytes, getErrorHeading } from '../utils/urlValidator';
import { PlatformIcon } from './PlatformIcons';

interface DownloaderStateCardProps {
  state: DownloaderState;
  processingStage: string;
  result: VideoResult | null;
  activeDownload: ActiveDownload | null;
  completedFilename: string | null;
  error: DownloaderError | null;
  onDownloadFormat: (format: FormatOption) => void;
  onCancelDownload: () => void;
  onReset: () => void;
  onRetry: () => void;
}

export function DownloaderStateCard({
  state,
  processingStage,
  result,
  activeDownload,
  completedFilename,
  error,
  onDownloadFormat,
  onCancelDownload,
  onReset,
  onRetry,
}: DownloaderStateCardProps) {
  const [thumbFailed, setThumbFailed] = useState(false);

  useEffect(() => {
    setThumbFailed(false);
  }, [result?.thumbnailUrl, result?.url]);

  if (state === 'empty') {
    return null;
  }

  // State 2: Processing
  if (state === 'processing') {
    return (
      <div
        data-testid="state-processing"
        role="status"
        aria-live="polite"
        className="p-6 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-md"
      >
        <div className="flex items-center gap-4">
          <div
            className="w-10 h-10 rounded-full border-2 border-amber-orange border-t-transparent animate-spin shrink-0"
            aria-hidden="true"
          />
          <div className="flex flex-col gap-1 min-w-0">
            <p className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              Processing your video...
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {processingStage}
            </p>
          </div>
        </div>
        <div
          className="mt-4 w-full h-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden"
          role="progressbar"
          aria-label="Processing your video"
        >
          <div className="h-full rounded-full bg-gradient-to-r from-amber-orange to-secondary-amber qvd-indeterminate-bar" />
        </div>
      </div>
    );
  }

  // State 4: Downloading
  if (state === 'downloading' && activeDownload) {
    const hasPercent = activeDownload.progressPercent !== null;
    const receivedLabel = formatBytes(activeDownload.receivedBytes) ?? '0 B';
    const totalLabel = formatBytes(activeDownload.totalBytes);

    return (
      <div
        data-testid="state-downloading"
        role="status"
        aria-live="polite"
        className="p-6 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-amber-orange/60 shadow-md flex flex-col gap-4"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className="w-10 h-10 rounded-full border-2 border-amber-orange border-t-transparent animate-spin shrink-0"
              aria-hidden="true"
            />
            <div className="flex flex-col gap-0.5 min-w-0">
              <p className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                Downloading {activeDownload.format.label}...
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {activeDownload.filename}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {hasPercent && (
              <span className="font-title text-title-lg text-amber-text-light dark:text-secondary-amber tabular-nums">
                {activeDownload.progressPercent}%
              </span>
            )}
            <button
              type="button"
              onClick={onCancelDownload}
              aria-label="Cancel download"
              className="inline-flex items-center justify-center w-9 h-9 rounded-DEFAULT bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          className="w-full h-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden"
          role="progressbar"
          aria-valuenow={hasPercent ? activeDownload.progressPercent ?? 0 : undefined}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Download progress"
        >
          {hasPercent ? (
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-orange to-secondary-amber transition-all duration-150 ease-out"
              style={{ width: `${activeDownload.progressPercent}%` }}
            />
          ) : (
            <div className="h-full rounded-full bg-gradient-to-r from-amber-orange to-secondary-amber qvd-indeterminate-bar" />
          )}
        </div>

        <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
          {totalLabel
            ? `${receivedLabel} of ${totalLabel} received`
            : `${receivedLabel} received — preparing file for your Downloads folder`}
        </p>
      </div>
    );
  }

  // State 5: Completed
  if (state === 'completed') {
    return (
      <div
        data-testid="state-completed"
        role="status"
        aria-live="polite"
        className="p-6 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-success/50 shadow-md flex flex-col gap-4"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-full bg-success/15 text-success flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Your video download has started.
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {completedFilename
                ? `Your browser is saving "${completedFilename}" to your default Downloads folder.`
                : 'Your browser is saving the file to your default Downloads folder.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-gradient-to-r from-amber-orange to-secondary-amber text-smokey-black font-label text-label-md hover:brightness-105 active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Download Another Video</span>
          </button>

          {result && result.formats.length > 0 && (
            <button
              type="button"
              onClick={() => onDownloadFormat(result.formats[0])}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:border-amber-orange transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Download Again</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // State 6: Error
  if (state === 'error' && error) {
    const isRetryable =
      error.code === 'NETWORK_ERROR' || error.code === 'PROCESSING_FAILED';

    return (
      <div
        data-testid="state-error"
        role="alert"
        className="p-6 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-error/50 shadow-md flex flex-col gap-4"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-full bg-error/15 text-error flex items-center justify-center shrink-0">
            <AlertCircle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              {getErrorHeading(error.code)}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {error.message}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {isRetryable && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-gradient-to-r from-amber-orange to-secondary-amber text-smokey-black font-label text-label-md hover:brightness-105 active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Try Again</span>
            </button>
          )}
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:border-amber-orange transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Try Another Link</span>
          </button>
        </div>
      </div>
    );
  }

  // State 3: Video Ready
  if (state === 'ready' && result) {
    const showThumbnail = Boolean(result.thumbnailUrl && !thumbFailed);

    return (
      <div
        data-testid="state-ready"
        className="p-5 md:p-6 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-md"
      >
        <div className="flex flex-col md:flex-row gap-5 pb-5 border-b border-light-outline-variant dark:border-dark-outline-variant">
          {/* Thumbnail (real from API/oEmbed, or clean icon placeholder if none exists) */}
          <div className="relative w-full md:w-52 h-32 rounded-md bg-gradient-to-br from-dark-gray to-smokey-black border border-dark-outline-variant flex items-center justify-center shrink-0 overflow-hidden">
            {showThumbnail ? (
              <img
                src={result.thumbnailUrl!}
                alt={`${result.title} thumbnail`}
                referrerPolicy="no-referrer"
                onError={() => setThumbFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-1.5 text-secondary-amber">
                {result.platformId ? (
                  <PlatformIcon platform={result.platformId} className="w-9 h-9" />
                ) : (
                  <Film className="w-9 h-9" aria-hidden="true" />
                )}
                <span className="font-label text-label-sm text-soft-white/80">
                  {result.platform}
                </span>
              </div>
            )}
            {result.duration && (
              <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-sm bg-smokey-black/85 text-soft-white font-label text-label-sm tabular-nums">
                {result.duration}
              </span>
            )}
          </div>

          {/* Real Video Metadata */}
          <div className="flex-1 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex flex-col gap-1.5">
              <p className="font-label text-label-sm text-amber-text-light dark:text-secondary-amber">
                <span>{result.platform}</span>
                {result.isDirectVideo && result.platform !== 'Direct Video' && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>Direct Video File</span>
                  </>
                )}
                {result.author && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {result.author}
                    </span>
                  </>
                )}
              </p>
              <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface break-words">
                {result.title}
              </h2>
            </div>

            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {result.downloadAvailable
                ? 'Choose an available format below to save this video directly to your Downloads folder.'
                : 'No authorized downloadable streams are currently available for this platform link.'}
            </p>
          </div>
        </div>

        {/* Real Available Formats OR Honest Unavailable Notice */}
        {result.downloadAvailable && result.formats.length > 0 ? (
          <div className="pt-4 flex flex-col gap-3">
            <div
              className={`grid grid-cols-1 gap-3 ${
                result.formats.length > 1 ? 'sm:grid-cols-2' : ''
              }`}
            >
              {result.formats.map((format) => {
                const sizeLabel = formatBytes(format.sizeBytes);
                return (
                  <div
                    key={format.id}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                        {format.label}
                      </span>
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {format.container}
                        {sizeLabel ? ` · ${sizeLabel}` : ''}
                        {format.kind === 'video' && !format.hasAudio ? ' · Video only' : ''}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDownloadFormat(format)}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-DEFAULT font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange ${
                        format.isPrimary
                          ? 'bg-gradient-to-r from-amber-orange to-secondary-amber text-smokey-black hover:brightness-105 active:scale-95 transition-transform duration-state-change'
                          : 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface hover:border-amber-orange border border-light-outline-variant dark:border-dark-outline-variant transition-colors duration-state-change'
                      }`}
                    >
                      {format.kind === 'audio' ? (
                        <Music className="w-4 h-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>Download</span>
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onReset}
                className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-amber-text-light dark:hover:text-secondary-amber transition-colors cursor-pointer"
              >
                Process another link
              </button>
            </div>
          </div>
        ) : (
          <div className="pt-4 flex flex-col gap-3">
            <div className="p-4 rounded-md bg-light-surface dark:bg-dark-surface border border-amber-orange/40 flex items-start gap-3">
              <Info
                className="w-5 h-5 text-amber-text-light dark:text-secondary-amber shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-1 min-w-0">
                <p className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  {result.requiresConfiguration
                    ? 'Download unavailable without authorized API'
                    : 'Download unavailable for this link'}
                </p>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {result.unavailableReason}
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:border-amber-orange transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Try Another Link</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
}
