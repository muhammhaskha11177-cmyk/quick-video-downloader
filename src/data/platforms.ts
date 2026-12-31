import type { PlatformConfig, PlatformId } from '../types/video';

export const PLATFORMS: PlatformConfig[] = [
  {
    id: 'TikTok',
    cardTitle: 'TikTok Downloader',
    description: 'Supports public TikTok video links with metadata lookup and authorized format processing.',
    formatsLabel: 'MP4 · HD · Audio',
    urlHint: 'https://www.tiktok.com/@username/video/...',
  },
  {
    id: 'Facebook',
    cardTitle: 'Facebook Video Downloader',
    description: 'Supports public Facebook Watch, Reels, and video post URLs via authorized Meta APIs.',
    formatsLabel: 'SD · 720p · 1080p',
    urlHint: 'https://www.facebook.com/watch/?v=...',
  },
  {
    id: 'YouTube',
    cardTitle: 'YouTube Video Downloader',
    description: 'Recognizes public YouTube links for video details and authorized downloads where permitted.',
    formatsLabel: 'Details · Authorized MP4',
    urlHint: 'https://www.youtube.com/watch?v=...',
  },
  {
    id: 'Instagram',
    cardTitle: 'Instagram Video Downloader',
    description: 'Supports public Instagram Reels and video posts via authorized Meta API credentials.',
    formatsLabel: 'Reels · MP4 · HD',
    urlHint: 'https://www.instagram.com/reel/...',
  },
  {
    id: 'Snapchat',
    cardTitle: 'Snapchat Video Downloader',
    description: 'Accepts public Snapchat Spotlight links when an authorized video processing API is configured.',
    formatsLabel: 'Spotlight · MP4',
    urlHint: 'https://www.snapchat.com/spotlight/...',
  },
];

export const PLATFORM_MAP: Record<PlatformId, PlatformConfig> = PLATFORMS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<PlatformId, PlatformConfig>
);

export interface FaqItem {
  question: string;
  answer: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'Which platforms does Quick Video Downloader support?',
    answer:
      'Quick Video Downloader recognizes public video links from TikTok, Facebook, YouTube, Instagram (including Reels), and Snapchat Spotlight, as well as direct public MP4, WebM, MOV, and M4V video file URLs.',
  },
  {
    question: 'Where are downloaded videos saved on my device?',
    answer:
      'Files are downloaded using your browser’s standard download mechanism and saved directly to your browser’s configured Downloads folder (for example, the Downloads folder on Windows PC). The site never accesses your private folders.',
  },
  {
    question: 'Why do some platform links show metadata without a direct download button?',
    answer:
      'We only use authorized APIs and public metadata endpoints without bypassing platform authentication, DRM, or access restrictions. When a server-side authorized video processing service is configured, available downloadable formats appear automatically.',
  },
  {
    question: 'Can I download private or login-protected videos?',
    answer:
      'No. Quick Video Downloader only processes public videos that you own or have permission to download through authorized methods. Private or restricted content is rejected cleanly.',
  },
];

export interface FeatureItem {
  title: string;
  description: string;
  icon: 'touch_app' | 'bolt' | 'high_quality' | 'smartphone' | 'lock_open' | 'auto_awesome';
}

export const FEATURE_ITEMS: FeatureItem[] = [
  {
    title: 'Simple & User-Friendly Interface',
    description: 'A focused single-bar workflow that lets anyone paste a link, inspect real details, and download cleanly.',
    icon: 'touch_app',
  },
  {
    title: 'Fast Link Validation',
    description: 'Validates URLs and identifies supported platforms instantly before sending secure server requests.',
    icon: 'bolt',
  },
  {
    title: 'Real Video Formats & Progress',
    description: 'Displays verified format options, file sizes, and live download progress when supported by the source.',
    icon: 'high_quality',
  },
  {
    title: 'Mobile-Friendly Experience',
    description: 'Responsive layouts and tap-ready controls designed for Windows desktops, phones, and tablets.',
    icon: 'smartphone',
  },
  {
    title: 'No Complicated Registration',
    description: 'Process public links and download supported videos immediately with zero accounts or tracking cookies.',
    icon: 'lock_open',
  },
  {
    title: 'Clean and Secure Architecture',
    description: 'Server-side URL verification, request timeouts, file-size limits, and native browser Downloads handling.',
    icon: 'auto_awesome',
  },
];

export interface StepItem {
  title: string;
  description: string;
  icon: 'content_copy' | 'content_paste_go' | 'download_for_offline';
}

export const HOW_IT_WORKS_STEPS: StepItem[] = [
  {
    title: 'Copy the Video URL',
    description: 'Copy a public video link from TikTok, Facebook, YouTube, Instagram, Snapchat, or a direct MP4/WebM file.',
    icon: 'content_copy',
  },
  {
    title: 'Paste Into the Downloader',
    description: 'Paste the link into the input field above using the paste button or Ctrl+V, then click Download.',
    icon: 'content_paste_go',
  },
  {
    title: 'Choose Format & Save',
    description: 'Review the real video details and available formats, then click Download to save straight to your Downloads folder.',
    icon: 'download_for_offline',
  },
];
