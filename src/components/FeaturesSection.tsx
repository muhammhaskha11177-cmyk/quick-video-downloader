import { Hand, LockOpen, MonitorPlay, Smartphone, Sparkles, Zap } from 'lucide-react';
import { FEATURE_ITEMS, type FeatureItem } from '../data/platforms';

function FeatureIcon({ icon }: { icon: FeatureItem['icon'] }) {
  switch (icon) {
    case 'touch_app':
      return <Hand className="w-5 h-5" aria-hidden="true" />;
    case 'bolt':
      return <Zap className="w-5 h-5" aria-hidden="true" />;
    case 'high_quality':
      return <MonitorPlay className="w-5 h-5" aria-hidden="true" />;
    case 'smartphone':
      return <Smartphone className="w-5 h-5" aria-hidden="true" />;
    case 'lock_open':
      return <LockOpen className="w-5 h-5" aria-hidden="true" />;
    case 'auto_awesome':
      return <Sparkles className="w-5 h-5" aria-hidden="true" />;
  }
}

export function FeaturesSection() {
  return (
    <section id="features" className="py-16 md:py-20">
      <div className="max-w-6xl mx-auto px-gutter-lg">
        <div className="max-w-2xl mb-10 flex flex-col gap-3">
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Built for Speed and Clarity
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
            Everything you need to grab videos reliably on desktop or mobile, without clutter or sign-up walls.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
          {FEATURE_ITEMS.map((feature) => (
            <article
              key={feature.title}
              className="h-full p-6 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-3"
            >
              <div className="w-10 h-10 rounded-md bg-amber-orange/15 text-amber-text-light dark:text-secondary-amber flex items-center justify-center">
                <FeatureIcon icon={feature.icon} />
              </div>
              <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                {feature.title}
              </h3>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {feature.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
