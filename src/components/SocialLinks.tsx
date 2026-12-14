import { ExternalLink } from 'lucide-react';
import {
  OFFICIAL_CHANNEL_NAME,
  OFFICIAL_WHATSAPP_CHANNEL_URL,
  OFFICIAL_YOUTUBE_CHANNEL_URL,
} from '../services/videoMappingService';

export function YouTubeIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
    </svg>
  );
}

export function WhatsAppIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.6 5.96L0 24l6.29-1.65a11.87 11.87 0 0 0 5.77 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.18-3.47-8.42zm-8.46 18.33h-.01a9.87 9.87 0 0 1-5.04-1.38l-.36-.21-3.73.98 1-3.64-.24-.37a9.87 9.87 0 0 1-1.52-5.27c0-5.46 4.45-9.9 9.91-9.9 2.65 0 5.14 1.03 7.01 2.9a9.84 9.84 0 0 1 2.9 7.01c0 5.46-4.45 9.88-9.92 9.88zm5.43-7.42c-.3-.15-1.76-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.08-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.42.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.35z" />
    </svg>
  );
}

interface Props {
  variant?: 'header' | 'footer';
}

export function SocialLinks({ variant = 'header' }: Props) {
  if (variant === 'footer') {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <a
          href={OFFICIAL_YOUTUBE_CHANNEL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#F2EBDD] transition-colors whitespace-nowrap"
        >
          <YouTubeIcon className="w-3.5 h-3.5 text-[#D6B15A]" />
          <span>{OFFICIAL_CHANNEL_NAME} YouTube</span>
          <ExternalLink className="w-3 h-3 text-[#A7A29A]" />
        </a>
        <a
          href={OFFICIAL_WHATSAPP_CHANNEL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#18191C] border border-[#303034] hover:border-[#43A779] text-xs font-medium text-[#F2EBDD] transition-colors whitespace-nowrap"
        >
          <WhatsAppIcon className="w-3.5 h-3.5 text-[#43A779]" />
          <span>WhatsApp Channel</span>
          <ExternalLink className="w-3 h-3 text-[#A7A29A]" />
        </a>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <a
        href={OFFICIAL_YOUTUBE_CHANNEL_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${OFFICIAL_CHANNEL_NAME} YouTube Channel`}
        title={`${OFFICIAL_CHANNEL_NAME} on YouTube`}
        className="inline-flex items-center gap-1.5 p-2 sm:px-2.5 sm:py-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#F2EBDD] transition-colors whitespace-nowrap shrink-0"
      >
        <YouTubeIcon className="w-3.5 h-3.5 text-[#D6B15A]" />
        <span className="hidden md:inline">YouTube</span>
      </a>
      <a
        href={OFFICIAL_WHATSAPP_CHANNEL_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Join ${OFFICIAL_CHANNEL_NAME} WhatsApp Channel`}
        title={`Join ${OFFICIAL_CHANNEL_NAME} WhatsApp Channel`}
        className="inline-flex items-center gap-1.5 p-2 sm:px-2.5 sm:py-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#43A779] text-xs font-medium text-[#F2EBDD] transition-colors whitespace-nowrap shrink-0"
      >
        <WhatsAppIcon className="w-3.5 h-3.5 text-[#43A779]" />
        <span className="hidden md:inline">WhatsApp</span>
      </a>
    </div>
  );
}
