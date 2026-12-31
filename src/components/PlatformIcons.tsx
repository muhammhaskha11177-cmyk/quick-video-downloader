import type { PlatformId } from '../types/video';

interface PlatformIconProps {
  platform: PlatformId;
  className?: string;
}

export function PlatformIcon({ platform, className = 'w-5 h-5' }: PlatformIconProps) {
  switch (platform) {
    case 'TikTok':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.18 8.18 0 0 0 4.78 1.52V6.76a4.85 4.85 0 0 1-1.01-.07z" />
        </svg>
      );
    case 'Facebook':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.84 3.44 8.87 8 9.8V15H8v-3h2V9.5C10 7.57 11.57 6 13.5 6H16v3h-2c-.55 0-1 .45-1 1v2h3v3h-3v6.95c5.05-.5 9-4.76 9-9.95z" />
        </svg>
      );
    case 'YouTube':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.95C17.93 4.78 12 4.78 12 4.78s-5.93 0-7.64.46A2.75 2.75 0 0 0 2.42 7.2 28.6 28.6 0 0 0 2 12a28.6 28.6 0 0 0 .42 4.81 2.75 2.75 0 0 0 1.94 1.95c1.71.46 7.64.46 7.64.46s5.93 0 7.64-.46a2.75 2.75 0 0 0 1.94-1.95A28.6 28.6 0 0 0 22 12a28.6 28.6 0 0 0-.42-4.81zM10 15.11V8.89L15.4 12 10 15.11z" />
        </svg>
      );
    case 'Instagram':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3z" />
        </svg>
      );
    case 'Snapchat':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12.02 2c2.97 0 5.36 2.17 5.5 5.45.05 1.18-.14 2.25-.22 2.66.43.22.92.22 1.3.04.26-.12.56-.16.82-.02.34.18.5.56.37.92-.16.45-.75.72-1.28.92-.22.08-.46.17-.6.3-.18.17-.17.44-.03.69.67 1.2 1.85 2.15 3.16 2.57.42.13.68.48.62.88-.06.42-.43.73-.9.82-.68.13-1.4.2-2.06.44-.23.09-.35.28-.47.55-.16.36-.34.77-.87.77-.36 0-.77-.18-1.27-.36-.62-.23-1.3-.47-2.06-.47-.78 0-1.46.24-2.08.47-.5.18-.91.36-1.27.36-.52 0-.7-.41-.86-.77-.12-.27-.24-.46-.47-.55-.66-.24-1.38-.31-2.06-.44-.47-.09-.84-.4-.9-.82-.06-.4.2-.75.62-.88 1.31-.42 2.49-1.37 3.16-2.57.14-.25.15-.52-.03-.69-.14-.13-.38-.22-.6-.3-.53-.2-1.12-.47-1.28-.92-.13-.36.03-.74.37-.92.26-.14.56-.1.82.02.38.18.87.18 1.3-.04-.08-.41-.27-1.48-.22-2.66C6.66 4.17 9.05 2 12.02 2z" />
        </svg>
      );
  }
}

export function BrandMark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const boxClass = size === 'sm' ? 'w-8 h-8' : 'w-9 h-9';
  const svgClass = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
  return (
    <div
      className={`${boxClass} rounded-md bg-gradient-to-br from-amber-orange to-secondary-amber flex items-center justify-center shadow-sm shrink-0`}
    >
      <svg className={`${svgClass} text-smokey-black`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3V14M12 14L7.5 9.5M12 14L16.5 9.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M5 17.5V19C5 19.5523 5.44772 20 6 20H18C18.5523 20 19 19.5523 19 19V17.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
