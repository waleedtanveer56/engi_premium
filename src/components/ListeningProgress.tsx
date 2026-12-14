interface Props {
  currentSectionLabel: string;
  currentChunkIndex: number;
  totalChunks: number;
  progressPercent: number;
  isActive: boolean;
}

export function ListeningProgress({
  currentSectionLabel,
  currentChunkIndex,
  totalChunks,
  progressPercent,
  isActive,
}: Props) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-[#F2EBDD] truncate font-medium">
          {isActive ? `Now reading: ${currentSectionLabel}` : currentSectionLabel}
        </span>
        <span className="font-mono text-[11px] text-[#A7A29A] tabular-nums shrink-0">
          {totalChunks > 0 ? `Part ${Math.min(currentChunkIndex + 1, totalChunks)} / ${totalChunks}` : 'Ready'}
        </span>
      </div>
      <div
        className="w-full h-1.5 bg-[#090A0D] rounded-full overflow-hidden"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPercent}
        aria-label="Lecture listening progress"
      >
        <div
          className="h-full bg-[#D6B15A] transition-all duration-200"
          style={{ width: `${progressPercent}%` }}
        />
      </div>
    </div>
  );
}
