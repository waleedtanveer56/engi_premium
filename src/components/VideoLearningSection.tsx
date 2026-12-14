import { CheckCircle2, ExternalLink, Film, Library, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  getVideosForLesson,
  OFFICIAL_CHANNEL_NAME,
  OFFICIAL_PLAYLIST_URL,
} from '../services/videoMappingService';
import { getAllVideoProgress, upsertVideoProgress } from '../storage/db';
import { setLastWatchedVideoId } from '../storage/preferences';
import type { VideoProgressRecord, VideoWatchStatus, YouTubeVideoRecord } from '../types';
import { YouTubeVideoCard } from './YouTubeVideoCard';
import { YouTubeVideoPlayer } from './YouTubeVideoPlayer';

interface Props {
  lessonId: number;
  lessonTitle: string;
  onOpenVideoLibrary?: () => void;
}

export function VideoLearningSection({ lessonId, lessonTitle, onOpenVideoLibrary }: Props) {
  const videos = useMemo(() => getVideosForLesson(lessonId), [lessonId]);
  const [progressMap, setProgressMap] = useState<Record<string, VideoProgressRecord>>({});
  const [activeVideo, setActiveVideo] = useState<YouTubeVideoRecord | null>(null);

  useEffect(() => {
    setActiveVideo(null);
    getAllVideoProgress().then(setProgressMap);
  }, [lessonId]);

  const completedCount = useMemo(
    () => videos.filter((v) => progressMap[v.videoId]?.status === 'completed').length,
    [videos, progressMap]
  );

  const handlePlayInline = async (video: YouTubeVideoRecord) => {
    setActiveVideo(video);
    setLastWatchedVideoId(video.videoId);
    const updated = await upsertVideoProgress(video.videoId, {
      status: 'watching',
      durationSeconds: video.durationSeconds,
    });
    setProgressMap((prev) => ({ ...prev, [video.videoId]: updated }));
  };

  const handleToggleComplete = async (video: YouTubeVideoRecord, nextStatus: VideoWatchStatus) => {
    const updated = await upsertVideoProgress(video.videoId, {
      status: nextStatus,
      durationSeconds: video.durationSeconds,
      watchedSeconds: nextStatus === 'completed' ? video.durationSeconds : 0,
    });
    setProgressMap((prev) => ({ ...prev, [video.videoId]: updated }));
  };

  return (
    <section
      aria-label="Video Learning — Watch and Understand"
      className="bg-[#18191C] border border-[#303034] rounded-2xl p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#303034] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
            <Film className="w-3.5 h-3.5" />
            <span>VIDEO LEARNING — WATCH &amp; UNDERSTAND</span>
          </div>
          <p className="text-sm text-[#A7A29A]">
            Strengthen your understanding with visual explanations from {OFFICIAL_CHANNEL_NAME}.
          </p>
        </div>

        {videos.length > 0 && (
          <div className="text-xs text-[#E8D19A] font-mono tabular-nums shrink-0">
            Video learning progress: {completedCount} of {videos.length} completed.
          </div>
        )}
      </div>

      {videos.length === 0 ? (
        <div className="bg-[#111214] border border-[#303034] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-medium text-[#F2EBDD]">
              No standalone playlist video is mapped directly to {lessonTitle}.
            </p>
            <p className="text-xs text-[#A7A29A] leading-relaxed">
              Study the complete written lecture and Engi Listen audio above, or browse all 35 course videos in My Video Library.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenVideoLibrary && (
              <button
                type="button"
                onClick={onOpenVideoLibrary}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] cursor-pointer whitespace-nowrap"
              >
                <Library className="w-3.5 h-3.5" />
                <span>Open Video Library</span>
              </button>
            )}
            <a
              href={OFFICIAL_PLAYLIST_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#18191C] border border-[#303034] hover:border-[#A98238] text-xs font-medium text-[#F2EBDD] whitespace-nowrap"
            >
              <span>Full ECS Playlist</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Active Lazy-Loaded Embedded Player */}
          {activeVideo && (
            <div className="bg-[#111214] border border-[#D6B15A]/50 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-[11px] font-mono text-[#D6B15A]">
                    Now Playing · Playlist Video #{String(activeVideo.playlistPosition).padStart(2, '0')}
                    {activeVideo.duration ? ` · ${activeVideo.duration}` : ''}
                  </p>
                  <h4 className="text-base font-semibold text-[#F2EBDD] leading-snug">
                    {activeVideo.title}
                  </h4>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      handleToggleComplete(
                        activeVideo,
                        progressMap[activeVideo.videoId]?.status === 'completed'
                          ? 'not_started'
                          : 'completed'
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                      progressMap[activeVideo.videoId]?.status === 'completed'
                        ? 'bg-[#43A779]/15 border-[#43A779]/50 text-[#43A779]'
                        : 'bg-[#18191C] border-[#303034] text-[#F2EBDD] hover:border-[#D6B15A]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {progressMap[activeVideo.videoId]?.status === 'completed'
                        ? 'Completed'
                        : 'Mark as Completed'}
                    </span>
                  </button>
                  <a
                    href={activeVideo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] text-xs text-[#A7A29A] hover:text-[#E8D19A]"
                  >
                    <span>Watch on YouTube</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setActiveVideo(null)}
                    aria-label="Close video player"
                    className="p-1.5 rounded-lg text-[#A7A29A] hover:text-[#F2EBDD] hover:bg-[#18191C] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <YouTubeVideoPlayer
                video={activeVideo}
                onStartWatching={() => {
                  upsertVideoProgress(activeVideo.videoId, {
                    status: 'watching',
                    durationSeconds: activeVideo.durationSeconds,
                  }).then((u) => setProgressMap((p) => ({ ...p, [activeVideo.videoId]: u })));
                }}
                onProgressTick={(watchedSeconds, durationSeconds) => {
                  upsertVideoProgress(activeVideo.videoId, {
                    status: durationSeconds > 0 && watchedSeconds / durationSeconds >= 0.85 ? 'completed' : 'watching',
                    watchedSeconds,
                    durationSeconds: durationSeconds || activeVideo.durationSeconds,
                  }).then((u) => setProgressMap((p) => ({ ...p, [activeVideo.videoId]: u })));
                }}
                onEnded={() => {
                  upsertVideoProgress(activeVideo.videoId, {
                    status: 'completed',
                    watchedSeconds: activeVideo.durationSeconds,
                    durationSeconds: activeVideo.durationSeconds,
                  }).then((u) => setProgressMap((p) => ({ ...p, [activeVideo.videoId]: u })));
                }}
              />

              {activeVideo.description && (
                <p className="text-xs text-[#A7A29A] whitespace-pre-line leading-relaxed">
                  {activeVideo.description}
                </p>
              )}
            </div>
          )}

          {/* Video Cards Grid */}
          <div className={`grid grid-cols-1 ${videos.length > 1 ? 'md:grid-cols-2' : 'max-w-xl'} gap-4`}>
            {videos.map((v) => (
              <YouTubeVideoCard
                key={v.videoId}
                video={v}
                progress={progressMap[v.videoId]}
                isSelected={activeVideo?.videoId === v.videoId}
                onPlayInline={handlePlayInline}
                onToggleComplete={handleToggleComplete}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
