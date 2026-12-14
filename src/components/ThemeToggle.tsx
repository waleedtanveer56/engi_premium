import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface ThemeToggleProps {
  compact?: boolean;
  showLabelOnMobile?: boolean;
  className?: string;
}

export function ThemeToggle({
  compact = false,
  showLabelOnMobile = false,
  className = '',
}: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';
  const targetLabel = isLight ? 'Dark' : 'Light';
  const ariaLabel = isLight ? 'Switch to dark theme' : 'Switch to light theme';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={ariaLabel}
      aria-pressed={isLight}
      title={ariaLabel}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#F2EBDD] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
        compact ? 'p-2' : 'px-2.5 sm:px-3 py-1.5'
      } ${className}`}
    >
      {isLight ? (
        <Moon className="w-3.5 h-3.5 text-[#D6B15A] shrink-0" />
      ) : (
        <Sun className="w-3.5 h-3.5 text-[#D6B15A] shrink-0" />
      )}
      {!compact && (
        <span className={showLabelOnMobile ? 'inline' : 'hidden sm:inline'}>{targetLabel}</span>
      )}
    </button>
  );
}
