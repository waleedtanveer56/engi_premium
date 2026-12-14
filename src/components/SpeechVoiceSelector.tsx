import type { SpeechVoiceOption } from '../services/speechService';

interface Props {
  voices: SpeechVoiceOption[];
  selectedVoiceURI: string;
  onChange: (voiceURI: string) => void;
  disabled?: boolean;
}

export function SpeechVoiceSelector({ voices, selectedVoiceURI, onChange, disabled }: Props) {
  return (
    <div className="flex items-center gap-1.5 min-w-0">
      <label htmlFor="engi-listen-voice" className="text-[11px] text-[#A7A29A] whitespace-nowrap">
        Voice
      </label>
      <select
        id="engi-listen-voice"
        aria-label="Speech voice selection"
        disabled={disabled || voices.length === 0}
        value={selectedVoiceURI}
        onChange={(e) => onChange(e.target.value)}
        className="bg-[#111214] border border-[#303034] hover:border-[#A98238] rounded-lg px-2.5 py-1.5 text-xs text-[#F2EBDD] max-w-[180px] sm:max-w-[220px] truncate focus:outline-none focus:border-[#D6B15A] cursor-pointer disabled:opacity-45"
      >
        {voices.length === 0 ? (
          <option value="">Browser Default (English)</option>
        ) : (
          voices.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {v.name} ({v.lang}){v.isPreferredUK ? ' · UK' : v.isUrdu ? ' · Urdu' : ''}
            </option>
          ))
        )}
      </select>
    </div>
  );
}
