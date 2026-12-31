import { useRef, useState } from 'react';
import { ClipboardPaste, Download, Link2, X } from 'lucide-react';
import { PLATFORMS, PLATFORM_MAP } from '../data/platforms';
import type {
  ActiveDownload,
  DownloaderError,
  DownloaderState,
  FormatOption,
  PlatformId,
  VideoResult,
} from '../types/video';
import { DownloaderStateCard } from './DownloaderStateCard';
import { PlatformIcon } from './PlatformIcons';

interface HeroDownloaderProps {
  url: string;
  onUrlChange: (value: string) => void;
  selectedPlatform: PlatformId | null;
  detectedPlatform?: PlatformId | null;
  state: DownloaderState;
  processingStage: string;
  result: VideoResult | null;
  activeDownload: ActiveDownload | null;
  completedFilename: string | null;
  error: DownloaderError | null;
  onSubmitLookup: (targetUrl?: string) => void;
  onSelectPlatform: (platform: PlatformId) => void;
  onDownloadFormat: (format: FormatOption) => void;
  onCancelDownload: () => void;
  onReset: () => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export function HeroDownloader({
  url,
  onUrlChange,
  selectedPlatform,
  detectedPlatform = null,
  state,
  processingStage,
  result,
  activeDownload,
  completedFilename,
  error,
  onSubmitLookup,
  onSelectPlatform,
  onDownloadFormat,
  onCancelDownload,
  onReset,
  inputRef,
}: HeroDownloaderProps) {
  const internalRef = useRef<HTMLInputElement>(null);
  const resolvedInputRef = inputRef ?? internalRef;
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  const isBusy = state === 'processing' || state === 'downloading';

  const handlePaste = async () => {
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        setPasteNotice('Clipboard access is unavailable here. Press Ctrl+V (or Cmd+V) to paste.');
        resolvedInputRef.current?.focus();
        return;
      }
      const text = await navigator.clipboard.readText();
      if (text && text.trim().length > 0) {
        setPasteNotice(null);
        onUrlChange(text.trim());
        resolvedInputRef.current?.focus();
        return;
      }
      setPasteNotice('Your clipboard is empty. Copy a video link first.');
    } catch {
      setPasteNotice('Clipboard access was blocked. Allow permission or press Ctrl+V (or Cmd+V).');
    }
    resolvedInputRef.current?.focus();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPasteNotice(null);
    onSubmitLookup(url);
  };

  const handleClear = () => {
    setPasteNotice(null);
    onUrlChange('');
    onReset();
    resolvedInputRef.current?.focus();
  };

  const activeHint = selectedPlatform ? PLATFORM_MAP[selectedPlatform].urlHint : null;

  return (
    <section
      id="home"
      className="relative overflow-hidden pt-14 pb-16 md:pt-20 md:pb-24 border-b border-light-outline-variant dark:border-dark-outline-variant"
    >
      {/* Subtle Smoky & Amber Atmospheric Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-amber-orange/10 via-transparent to-transparent dark:from-amber-orange/15 dark:via-dark-surface-container-low/40 dark:to-dark-surface"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-full max-w-3xl h-64 rounded-full bg-amber-orange/10 dark:bg-amber-orange/15 blur-3xl"
      />

      <div className="relative max-w-4xl mx-auto px-gutter-lg text-center flex flex-col items-center gap-6">
        <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface text-balance max-w-3xl">
          Download Videos From Your Favorite Platforms
        </h1>

        <p className="font-body text-body-md md:text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty max-w-2xl">
          Save high-quality videos from TikTok, Facebook, YouTube, Instagram, and Snapchat in seconds. Paste any public link below to view available formats and download directly.
        </p>

        {/* Downloader URL Input Form (State 1: Empty & Persistent Input Bar) */}
        <form onSubmit={handleFormSubmit} className="w-full max-w-3xl mt-2" noValidate>
          <div className="p-2 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline shadow-lg focus-within:border-amber-orange dark:focus-within:border-amber-orange transition-colors duration-state-change">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1 flex items-center min-w-0">
                <Link2
                  className="w-5 h-5 absolute left-3.5 text-light-on-surface-variant dark:text-dark-on-surface-variant pointer-events-none"
                  aria-hidden="true"
                />
                <label htmlFor="video-url-input" className="sr-only">
                  Video URL
                </label>
                <input
                  ref={resolvedInputRef}
                  id="video-url-input"
                  type="url"
                  inputMode="url"
                  value={url}
                  onChange={(e) => {
                    if (pasteNotice) setPasteNotice(null);
                    onUrlChange(e.target.value);
                  }}
                  placeholder="Paste your video link here..."
                  className="w-full pl-11 pr-20 py-3.5 rounded-md bg-transparent border-0 text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant font-body text-body-md focus:ring-0 focus:outline-none truncate"
                />
                <div className="absolute right-2 flex items-center gap-1">
                  {url.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClear}
                      title="Clear link"
                      aria-label="Clear video link"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange transition-colors duration-state-change cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handlePaste()}
                    title="Paste from clipboard"
                    aria-label="Paste video link from clipboard"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-DEFAULT bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-amber-text-light dark:hover:text-secondary-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange transition-colors duration-state-change cursor-pointer"
                  >
                    <ClipboardPaste className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-md bg-gradient-to-r from-amber-orange to-secondary-amber text-smokey-black font-label shadow-md hover:brightness-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange transition-transform duration-state-change ease-state-change shrink-0 whitespace-nowrap disabled:opacity-70 cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                <span className="font-label text-label-lg">
                  {state === 'processing' ? 'Processing...' : 'Download'}
                </span>
              </button>
            </div>
          </div>

          {pasteNotice && (
            <p
              role="status"
              aria-live="polite"
              className="mt-2.5 text-left font-body text-body-sm text-amber-text-light dark:text-secondary-amber px-2"
            >
              {pasteNotice}
            </p>
          )}

          {!pasteNotice && state === 'empty' && detectedPlatform && (
            <p
              data-testid="detected-platform-indicator"
              className="mt-2.5 flex items-center gap-2 text-left font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant px-2"
            >
              <PlatformIcon
                platform={detectedPlatform}
                className="w-4 h-4 text-amber-text-light dark:text-secondary-amber shrink-0"
              />
              <span>
                Detected platform:{' '}
                <strong className="font-label font-semibold text-amber-text-light dark:text-secondary-amber">
                  {detectedPlatform}
                </strong>
              </span>
            </p>
          )}

          {!pasteNotice && state === 'empty' && !detectedPlatform && activeHint && (
            <p className="mt-2.5 text-left font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant px-2">
              Paste a public {selectedPlatform} link such as{' '}
              <span className="font-mono text-amber-text-light dark:text-secondary-amber">
                {activeHint}
              </span>
            </p>
          )}
        </form>

        {/* Five Supported Platform Selector Row */}
        <div
          className="flex flex-wrap items-center justify-center gap-3 pt-1"
          aria-label="Supported platforms quick selector"
        >
          {PLATFORMS.map((platform) => {
            const isSelected = selectedPlatform === platform.id;
            return (
              <button
                key={platform.id}
                type="button"
                onClick={() => onSelectPlatform(platform.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container border transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange ${
                  isSelected
                    ? 'border-amber-orange text-light-on-surface dark:text-dark-on-surface'
                    : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-amber-orange dark:hover:border-amber-orange text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                <PlatformIcon
                  platform={platform.id}
                  className={`w-4 h-4 shrink-0 ${
                    isSelected ? 'text-amber-text-light dark:text-secondary-amber' : ''
                  }`}
                />
                <span className="font-label text-label-md">{platform.id}</span>
              </button>
            );
          })}
        </div>

        {/* Dynamic State Card (States 2–6) */}
        {state !== 'empty' && (
          <div className="w-full max-w-3xl mt-4 text-left">
            <DownloaderStateCard
              state={state}
              processingStage={processingStage}
              result={result}
              activeDownload={activeDownload}
              completedFilename={completedFilename}
              error={error}
              onDownloadFormat={onDownloadFormat}
              onCancelDownload={onCancelDownload}
              onReset={onReset}
              onRetry={() => onSubmitLookup(url)}
            />
          </div>
        )}
      </div>
    </section>
  );
}
