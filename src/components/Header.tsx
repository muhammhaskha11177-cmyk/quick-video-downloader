import { useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { BrandMark } from './PlatformIcons';

interface HeaderProps {
  isDark: boolean;
  onToggleTheme: () => void;
}

const NAV_LINKS = [
  { href: '#home', label: 'Home' },
  { href: '#platforms', label: 'Supported Platforms' },
  { href: '#how-it-works', label: 'How It Works' },
  { href: '#faq', label: 'FAQ' },
];

export function Header({ isDark, onToggleTheme }: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full bg-light-surface/85 dark:bg-dark-surface/85 backdrop-blur-md border-b border-light-outline-variant dark:border-dark-outline-variant">
      <div className="max-w-6xl mx-auto px-gutter-lg h-16 flex items-center justify-between gap-4">
        <a
          href="#home"
          className="flex items-center gap-2.5 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange rounded-DEFAULT"
        >
          <BrandMark />
          <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface tracking-tight whitespace-nowrap shrink-0">
            Quick Video Downloader
          </span>
        </a>

        <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
          {NAV_LINKS.map((link, idx) => (
            <a
              key={link.href}
              href={link.href}
              className={`font-label text-label-md whitespace-nowrap shrink-0 hover:text-amber-text-light dark:hover:text-secondary-amber transition-colors duration-state-change ${
                idx === 0
                  ? 'text-light-on-surface dark:text-dark-on-surface'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle dark and light theme"
            aria-pressed={isDark}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-amber-orange dark:hover:border-amber-orange focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-secondary-amber shrink-0" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-amber-text-light shrink-0" aria-hidden="true" />
            )}
            <span className="font-label text-label-sm hidden sm:inline">
              {isDark ? 'Light' : 'Dark'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-menu"
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-DEFAULT bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-amber-orange focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-orange transition-colors duration-state-change cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          id="mobile-menu"
          aria-label="Mobile"
          className="md:hidden border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container px-gutter-lg py-4"
        >
          <div className="flex flex-col gap-3">
            {NAV_LINKS.map((link, idx) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`font-label text-label-lg py-2 hover:text-amber-text-light dark:hover:text-secondary-amber transition-colors duration-state-change ${
                  idx === 0
                    ? 'text-light-on-surface dark:text-dark-on-surface'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {link.label}
              </a>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
