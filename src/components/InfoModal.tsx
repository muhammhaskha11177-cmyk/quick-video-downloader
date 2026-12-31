import { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import type { InfoDialogType } from '../types/video';

interface InfoModalProps {
  dialog: InfoDialogType;
  onClose: () => void;
}

export function InfoModal({ dialog, onClose }: InfoModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!dialog) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dialog, onClose]);

  useEffect(() => {
    setSubmitted(false);
    setFormError(null);
  }, [dialog]);

  if (!dialog) return null;

  const titles: Record<Exclude<InfoDialogType, null>, string> = {
    about: 'About Quick Video Downloader',
    contact: 'Contact Us',
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !email.includes('@') || !message.trim()) {
      setFormError('Please fill in your name, a valid email address, and your message.');
      return;
    }
    setFormError(null);
    setSubmitted(true);
    setName('');
    setEmail('');
    setMessage('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-smokey-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant shadow-xl p-6 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2
            id="info-modal-title"
            className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface"
          >
            {titles[dialog]}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex items-center justify-center w-9 h-9 rounded-DEFAULT bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant space-y-3">
          {dialog === 'about' && (
            <>
              <p>
                Quick Video Downloader is a streamlined browser-based utility built for saving public videos from TikTok, Facebook, YouTube, Instagram, and Snapchat without clutter or registration walls.
              </p>
              <p>
                Whether you are on desktop or mobile, simply copy a share link, paste it into the input bar, and preview available resolution and audio formats in seconds.
              </p>
            </>
          )}

          {dialog === 'privacy' && (
            <>
              <p>
                Quick Video Downloader does not require user accounts, passwords, or tracking cookies. Your theme preference (dark or light mode) is stored locally in your browser.
              </p>
              <p>
                Submitted URLs are used strictly to resolve video metadata and format availability during your active session and are not sold or shared with third-party advertisers.
              </p>
            </>
          )}

          {dialog === 'terms' && (
            <>
              <p>
                Use Quick Video Downloader only for content you own or have explicit permission from the copyright holder to download and store offline.
              </p>
              <p>
                Private, login-protected, or restricted videos are not supported. Respect the terms of service of each source platform when saving or sharing media.
              </p>
            </>
          )}

          {dialog === 'contact' &&
            (submitted ? (
              <div className="flex flex-col items-start gap-2 p-4 rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant">
                <div className="flex items-center gap-2 text-success font-title text-title-md">
                  <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                  <span>Message received</span>
                </div>
                <p className="font-body text-body-sm">
                  Thanks for reaching out. Your note has been recorded in this session.
                </p>
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="flex flex-col gap-3" noValidate>
                <div className="flex flex-col gap-1">
                  <label htmlFor="contact-name" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-3.5 py-2.5 rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:outline-none focus:border-amber-orange"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="contact-email" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Email
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:outline-none focus:border-amber-orange"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label htmlFor="contact-message" className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="How can we help?"
                    className="w-full px-3.5 py-2.5 rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:outline-none focus:border-amber-orange resize-none"
                  />
                </div>

                {formError && (
                  <p role="alert" className="font-body text-body-sm text-error">
                    {formError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-DEFAULT border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:border-amber-orange transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-DEFAULT bg-gradient-to-r from-amber-orange to-secondary-amber text-smokey-black font-label text-label-md hover:brightness-105 active:scale-95 transition-transform cursor-pointer"
                  >
                    Send Message
                  </button>
                </div>
              </form>
            ))}
        </div>

        {dialog !== 'contact' && (
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-DEFAULT bg-gradient-to-r from-amber-orange to-secondary-amber text-smokey-black font-label text-label-md hover:brightness-105 active:scale-95 transition-transform cursor-pointer"
            >
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
