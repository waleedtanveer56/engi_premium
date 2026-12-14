import { Square, Volume2 } from 'lucide-react';

interface Props {
  label?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  ariaLabel?: string;
}

export function InlineListenButton({
  label = 'Listen',
  active = false,
  disabled = false,
  onClick,
  ariaLabel,
}: Props) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel || (active ? `Stop ${label}` : label)}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
        active
          ? 'bg-[#D6B15A]/15 border-[#D6B15A] text-[#E8D19A]'
          : 'bg-[#111214] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD] hover:border-[#A98238]'
      }`}
    >
      {active ? <Square className="w-3 h-3 fill-current" /> : <Volume2 className="w-3.5 h-3.5 text-[#D6B15A]" />}
      <span>{active ? 'Stop' : label}</span>
    </button>
  );
}
