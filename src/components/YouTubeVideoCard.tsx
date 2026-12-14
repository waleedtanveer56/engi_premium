import { CheckCircle2, Clock, ExternalLink, Play, PlayCircle } from 'lucide-react';
import { useState } from 'react';
import type { VideoProgressRecord, VideoWatchStatus, YouTubeVideoRecord } from '../types';

interface Props {
  video: YouTubeVideoRecord;
  progress?: VideoProgressRecord;
  isSelected?: boolean;
  onPlayInline: (video: YouTubeVideoRecord) => void;
  onToggleComplete: (video: YouTubeVideoRecord, nextStatus: VideoWatchStatus) => void;
  onOpenLesson?: (lessonId: number) => void;
  showLessonLinks?: boolean;
}

export function YouTubeVideoCard({
  video,
  progress,
  isSelected = false,
  onPlayInline,
  onToggleComplete,
  onOpenLesson,
  showLessonLinks = false,
}: Props) {
  const [imgFailed, setImgFailed] = useState(false);
  const status: VideoWatchStatus = progress?.status ?? 'not_started';
  const isCompleted = status === 'completed';

  const statusLabel =
    status === 'completed' ? 'Completed' : status === 'watching' ? 'Watching' : 'Not Started';
  const statusColor =
    status === 'completed'
      ? 'text-[#43A779]'
      : status === 'watching'
      ? 'text-[#D6B15A]'
      : 'text-[#A7A29A]';

  const matchLabel =
    video.matchStatus === 'supplementary'
      ? 'Supplementary'
      : video.matchStatus === 'content_reviewed'
      ? 'Content-Reviewed'
      : video.matchStatus === 'needs_review'
      ? 'Needs Review'
      : video.matchStatus === 'unavailable'
      ? 'Unavailable'
      : 'Metadata-Matched';

  return (
    <article
      className={`bg-[#111214] border rounded-xl overflow-hidden flex flex-col transition-colors ${
        isSelected ? 'border-[#D6B15A]' : 'border-[#303034] hover:border-[#A98238]'
      }`}
    >
      {/* Lazy-Loaded Thumbnail Preview (No YouTube iframe until clicked) */}
      <button
        type="button"
        onClick={() => onPlayInline(video)}
        aria-label={`Play video: ${video.title}`}
        className="relative aspect-video w-full bg-[#090A0D] overflow-hidden group text-left cursor-pointer"
      >
        {!imgFailed ? (
          <img
            src={video.thumbnail}
            alt={video.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover opacity-90 group-hover:opacity-100 group-hover:scale-[1.02] transition-all duration-200"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#18191C] to-[#090A0D] p-4 text-center">
            <PlayCircle className="w-10 h-10 text-[#D6B15A] mb-2" />
            <span className="text-xs text-[#F2EBDD] line-clamp-2 font-medium">{video.topicTag}</span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex items-center justify-center">
          <span className="w-12 h-12 rounded-full bg-[#090A0D]/85 border border-[#D6B15A] text-[#D6B15A] flex items-center justify-center group-hover:bg-[#D6B15A] group-hover:text-[#090A0D] transition-colors">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </span>
        </div>
        {video.duration && (
          <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-[#090A0D]/90 font-mono text-[11px] text-[#F2EBDD] tabular-nums">
            {video.duration}
          </span>
        )}
        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#090A0D]/85 font-mono text-[10px] text-[#E8D19A] tabular-nums">
          #{String(video.playlistPosition).padStart(2, '0')}
        </span>
      </button>

      {/* Metadata & Actions */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="text-[#D6B15A] font-medium">{video.topicTag}</span>
            <span className="text-[#303034]" aria-hidden="true">·</span>
            <span className="text-[#A7A29A]">{matchLabel}</span>
            <span className="text-[#303034]" aria-hidden="true">·</span>
            <span className={`font-medium ${statusColor}`}>{statusLabel}</span>
            {video.duration && (
              <>
                <span className="text-[#303034]" aria-hidden="true">·</span>
                <span className="text-[#A7A29A] inline-flex items-center gap-1 tabular-nums">
                  <Clock className="w-3 h-3" />
                  {video.duration}
                </span>
              </>
            )}
          </div>

          <h4 className="text-sm font-semibold text-[#F2EBDD] leading-snug line-clamp-2">
            {video.title}
          </h4>

          {video.matchNote && (
            <p className="text-xs text-[#A7A29A] leading-relaxed line-clamp-2">{video.matchNote}</p>
          )}
        </div>

        <div className="space-y-2.5 pt-2 border-t border-[#303034]/70">
          {showLessonLinks && video.lessonIds.length > 0 && onOpenLesson && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-[#A7A29A]">Engi Lecture:</span>
              {video.lessonIds.map((lid) => (
                <button
                  key={lid}
                  type="button"
                  onClick={() => onOpenLesson(lid)}
                  className="text-[#E8D19A] hover:text-[#D6B15A] font-mono underline underline-offset-2 cursor-pointer"
                >
                  Lesson {String(lid).padStart(2, '0')}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onPlayInline(video)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>{isSelected ? 'Playing' : 'Watch Here'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onToggleComplete(video, isCompleted ? 'not_started' : 'completed')
                }
                aria-label={isCompleted ? `Mark ${video.title} as not completed` : `Mark ${video.title} as completed`}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isCompleted
                    ? 'bg-[#43A779]/15 border-[#43A779]/50 text-[#43A779]'
                    : 'bg-[#18191C] border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isCompleted ? 'Completed' : 'Mark Done'}</span>
              </button>
            </div>

            <a
              href={video.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-[#A7A29A] hover:text-[#E8D19A] transition-colors whitespace-nowrap"
            >
              <span>YouTube</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    </article>
  );
}
