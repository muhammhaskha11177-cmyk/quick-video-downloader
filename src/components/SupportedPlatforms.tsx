import { PLATFORMS } from '../data/platforms';
import type { PlatformId } from '../types/video';
import { PlatformIcon } from './PlatformIcons';

interface SupportedPlatformsProps {
  selectedPlatform: PlatformId | null;
  onSelectPlatform: (platform: PlatformId) => void;
}

export function SupportedPlatforms({ selectedPlatform, onSelectPlatform }: SupportedPlatformsProps) {
  return (
    <section id="platforms" className="py-16 md:py-20">
      <div className="max-w-6xl mx-auto px-gutter-lg">
        <div className="max-w-2xl mb-10 flex flex-col gap-3">
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Supported Platforms
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            One unified downloader built for five major video networks. Select a platform to see its supported link format and paste your URL above.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-stretch">
          {PLATFORMS.map((platform) => {
            const isSelected = selectedPlatform === platform.id;
            return (
              <button
                key={platform.id}
                type="button"
                onClick={() => onSelectPlatform(platform.id)}
                className={`text-left h-full p-5 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border shadow-sm hover:shadow-md transition-colors duration-state-change cursor-pointer flex flex-col justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange ${
                  isSelected
                    ? 'border-amber-orange'
                    : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-amber-orange dark:hover:border-amber-orange'
                }`}
              >
                <div className="flex flex-col gap-3">
                  <div className="w-11 h-11 rounded-md bg-amber-orange/15 text-amber-text-light dark:text-secondary-amber flex items-center justify-center">
                    <PlatformIcon platform={platform.id} className="w-6 h-6" />
                  </div>
                  <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    {platform.cardTitle}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {platform.description}
                  </p>
                </div>
                <span className="font-label text-label-sm text-amber-text-light dark:text-secondary-amber">
                  {platform.formatsLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
