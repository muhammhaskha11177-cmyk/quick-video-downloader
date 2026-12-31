import type { InfoDialogType } from '../types/video';
import { BrandMark } from './PlatformIcons';

interface FooterProps {
  onOpenDialog: (dialog: Exclude<InfoDialogType, null>) => void;
}

const FOOTER_LINKS: { label: string; dialog: Exclude<InfoDialogType, null> }[] = [
  { label: 'About Us', dialog: 'about' },
  { label: 'Contact Us', dialog: 'contact' },
  { label: 'Privacy Policy', dialog: 'privacy' },
  { label: 'Terms of Service', dialog: 'terms' },
];

export function Footer({ onOpenDialog }: FooterProps) {
  return (
    <footer className="border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface">
      <div className="max-w-6xl mx-auto px-gutter-lg py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex flex-col gap-2">
          <a href="#home" className="flex items-center gap-2.5 w-fit">
            <BrandMark size="sm" />
            <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              Quick Video Downloader
            </span>
          </a>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            © 2026 Quick Video Downloader. All rights reserved.
          </p>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap items-center gap-6">
          {FOOTER_LINKS.map((link) => (
            <button
              key={link.dialog}
              type="button"
              onClick={() => onOpenDialog(link.dialog)}
              className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-amber-text-light dark:hover:text-secondary-amber transition-colors duration-state-change cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange rounded-sm"
            >
              {link.label}
            </button>
          ))}
        </nav>
      </div>
    </footer>
  );
}
