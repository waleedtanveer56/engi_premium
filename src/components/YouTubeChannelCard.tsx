import { ExternalLink } from 'lucide-react';
import {
  OFFICIAL_CHANNEL_NAME,
  OFFICIAL_PLAYLIST_URL,
  OFFICIAL_YOUTUBE_CHANNEL_URL,
} from '../services/videoMappingService';
import { YouTubeIcon } from './SocialLinks';

export function YouTubeChannelCard() {
  return (
    <div className="bg-[#18191C] border border-[#303034] hover:border-[#A98238] rounded-2xl p-6 flex flex-col justify-between space-y-5 transition-colors">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#202124] border border-[#303034] flex items-center justify-center">
            <YouTubeIcon className="w-5 h-5 text-[#D6B15A]" />
          </div>
          <span className="text-[11px] font-mono text-[#A7A29A]">@castrategystudy</span>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-xl font-semibold text-[#F2EBDD]">
            {OFFICIAL_CHANNEL_NAME} on YouTube
          </h3>
          <p className="text-sm text-[#A7A29A] leading-relaxed">
            Watch complete ICAP English Communication Skills video lectures, exam strategy sessions, and step-by-step walkthroughs designed for CA students.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <a
          href={OFFICIAL_YOUTUBE_CHANNEL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] transition-colors whitespace-nowrap"
        >
          <YouTubeIcon className="w-3.5 h-3.5" />
          <span>Subscribe on YouTube</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
        <a
          href={OFFICIAL_PLAYLIST_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#A98238] text-xs font-medium text-[#F2EBDD] transition-colors whitespace-nowrap"
        >
          <span>Full ECS Playlist</span>
          <ExternalLink className="w-3 h-3 text-[#A7A29A]" />
        </a>
      </div>
    </div>
  );
}
