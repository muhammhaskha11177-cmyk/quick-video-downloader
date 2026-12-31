import { CircleArrowDown, ClipboardCheck, Copy } from 'lucide-react';
import { HOW_IT_WORKS_STEPS, type StepItem } from '../data/platforms';

function StepIcon({ icon }: { icon: StepItem['icon'] }) {
  switch (icon) {
    case 'content_copy':
      return <Copy className="w-6 h-6" aria-hidden="true" />;
    case 'content_paste_go':
      return <ClipboardCheck className="w-6 h-6" aria-hidden="true" />;
    case 'download_for_offline':
      return <CircleArrowDown className="w-6 h-6" aria-hidden="true" />;
  }
}

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="py-16 md:py-20 bg-light-surface-container-low dark:bg-dark-surface-container-low border-y border-light-outline-variant dark:border-dark-outline-variant"
    >
      <div className="max-w-6xl mx-auto px-gutter-lg">
        <div className="max-w-2xl mb-10 flex flex-col gap-3">
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            How It Works
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Three straightforward steps to save any supported video without installing extensions or desktop software.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {HOW_IT_WORKS_STEPS.map((step) => (
            <article
              key={step.title}
              className="h-full p-6 rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-sm flex flex-col gap-4"
            >
              <div className="w-12 h-12 rounded-md bg-gradient-to-br from-amber-orange/20 to-secondary-amber/10 border border-amber-orange/30 text-amber-text-light dark:text-secondary-amber flex items-center justify-center">
                <StepIcon icon={step.icon} />
              </div>
              <div className="flex flex-col gap-2">
                <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                  {step.title}
                </h3>
                <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {step.description}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
