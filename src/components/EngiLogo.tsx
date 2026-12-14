import React from 'react';

interface EngiLogoProps {
  compact?: boolean;
  size?: number;
}

export const EngiLogo: React.FC<EngiLogoProps> = ({ compact = false, size = 34 }) => {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="14" fill="var(--engi-logo-bg)" />
        <rect x="2" y="2" width="60" height="60" rx="12" stroke="var(--engi-logo-ring)" strokeWidth="1.5" />
        <path
          d="M15 47.5C21.5 44.5 27 44.5 32 48.5C37 44.5 42.5 44.5 49 47.5"
          stroke="var(--engi-logo-wave)"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M21 17H45M21 17V41H45M21 29H39.5"
          stroke="var(--engi-logo-e)"
          strokeWidth="4.2"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
        <path d="M45 17V21.5M45 36.5V41" stroke="var(--engi-logo-serif)" strokeWidth="2.5" strokeLinecap="square" />
      </svg>
      {!compact && (
        <span className="font-display text-lg font-semibold tracking-tight text-[#F2EBDD]">
          Engi <span className="text-[#D6B15A]">Premium</span>
        </span>
      )}
    </span>
  );
};
