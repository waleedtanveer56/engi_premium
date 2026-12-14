import { SPEECH_SPEED_OPTIONS } from '../services/speechService';

interface Props {
  speed: number;
  onChange: (speed: number) => void;
  disabled?: boolean;
}

export function PlaybackSpeedSelector({ speed, onChange, disabled }: Props) {
  return (
    <div className="flex items-center gap-1.5">
      <label htmlFor="engi-listen-speed" className="text-[11px] text-[#A7A29A] whitespace-nowrap">
        Speed
      </label>
      <select
        id="engi-listen-speed"
        aria-label="Audio playback speed"
        disabled={disabled}
        value={speed}
        onChange={(e) => onChange(Number(e.target.value))}
        className="bg-[#111214] border border-[#303034] hover:border-[#A98238] rounded-lg px-2 py-1.5 text-xs font-mono text-[#E8D19A] tabular-nums focus:outline-none focus:border-[#D6B15A] cursor-pointer disabled:opacity-45"
      >
        {SPEECH_SPEED_OPTIONS.map((opt) => (
          <option key={opt} value={opt}>
            {opt.toFixed(2).replace(/\.00$/, '.0')}x
          </option>
        ))}
      </select>
    </div>
  );
}
