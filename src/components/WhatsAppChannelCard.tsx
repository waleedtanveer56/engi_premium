import { ExternalLink } from 'lucide-react';
import {
  OFFICIAL_CHANNEL_NAME,
  OFFICIAL_WHATSAPP_CHANNEL_URL,
} from '../services/videoMappingService';
import { WhatsAppIcon } from './SocialLinks';

export function WhatsAppChannelCard() {
  return (
    <div className="bg-[#18191C] border border-[#303034] hover:border-[#43A779]/70 rounded-2xl p-6 flex flex-col justify-between space-y-5 transition-colors">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#202124] border border-[#303034] flex items-center justify-center">
            <WhatsAppIcon className="w-5 h-5 text-[#43A779]" />
          </div>
          <span className="text-[11px] font-mono text-[#43A779]">Official Channel</span>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-xl font-semibold text-[#F2EBDD]">
            {OFFICIAL_CHANNEL_NAME} WhatsApp Channel
          </h3>
          <p className="text-sm text-[#A7A29A] leading-relaxed">
            Receive instant ICAP ECS exam updates, study reminders, practice worksheets, new lecture releases, and high-scoring preparation tips directly on WhatsApp.
          </p>
        </div>
      </div>

      <div className="pt-1">
        <a
          href={OFFICIAL_WHATSAPP_CHANNEL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#43A779] text-[#090A0D] font-semibold text-xs hover:bg-[#52ba89] transition-colors whitespace-nowrap"
        >
          <WhatsAppIcon className="w-3.5 h-3.5" />
          <span>Join WhatsApp Channel</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
}
