import {
  CheckCircle2,
  Download,
  ExternalLink,
  Film,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { MODULES } from '../content/modules';
import {
  applyCustomVideoImport,
  buildSampleVideoImportCSV,
  BUNDLED_PLAYLIST_MANIFEST,
  getActivePlaylistVideos,
  hasCustomVideoOverride,
  OFFICIAL_CHANNEL_NAME,
  OFFICIAL_PLAYLIST_URL,
  OFFICIAL_YOUTUBE_CHANNEL_URL,
  parseVideoImportCSV,
  parseVideoImportJSON,
  resetCustomVideoImport,
} from '../services/videoMappingService';
import { syncYouTubePlaylistFromServer } from '../services/youtubeService';
import { getAllVideoProgress, upsertVideoProgress } from '../storage/db';
import { getLastWatchedVideoId, setLastWatchedVideoId } from '../storage/preferences';
import type { VideoProgressRecord, VideoWatchStatus, YouTubeVideoRecord } from '../types';
import { YouTubeVideoCard } from './YouTubeVideoCard';
import { YouTubeVideoPlayer } from './YouTubeVideoPlayer';

interface Props {
  onOpenLesson: (lessonId: number) => void;
}

type StatusFilter = 'all' | 'not_started' | 'watching' | 'completed' | 'supplementary';

export function VideoLibrary({ onOpenLesson }: Props) {
  const [videos, setVideos] = useState<YouTubeVideoRecord[]>(() => getActivePlaylistVideos());
  const [progressMap, setProgressMap] = useState<Record<string, VideoProgressRecord>>({});
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [moduleFilter, setModuleFilter] = useState<number | 'all'>('all');
  const [activeVideo, setActiveVideo] = useState<YouTubeVideoRecord | null>(null);
  const [lastVideoId, setLastVideoId] = useState<string | null>(() => getLastWatchedVideoId());

  // Optional API Sync & JSON/CSV Importer state
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [isCustomOverride, setIsCustomOverride] = useState(() => hasCustomVideoOverride());

  useEffect(() => {
    getAllVideoProgress().then(setProgressMap);
  }, []);

  const completedTotal = useMemo(
    () => videos.filter((v) => progressMap[v.videoId]?.status === 'completed').length,
    [videos, progressMap]
  );

  const lastWatchedVideo = useMemo(
    () => (lastVideoId ? videos.find((v) => v.videoId === lastVideoId) || null : null),
    [lastVideoId, videos]
  );

  const filteredVideos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return videos.filter((v) => {
      if (q) {
        const hit =
          v.title.toLowerCase().includes(q) ||
          v.topicTag.toLowerCase().includes(q) ||
          (v.matchNote || '').toLowerCase().includes(q) ||
          v.lessonIds.some((id) => `lesson ${id}`.includes(q) || `l${id}`.includes(q));
        if (!hit) return false;
      }

      if (statusFilter === 'supplementary') {
        if (v.matchStatus !== 'supplementary' && v.lessonIds.length > 0) return false;
      } else if (statusFilter !== 'all') {
        const st = progressMap[v.videoId]?.status ?? 'not_started';
        if (st !== statusFilter) return false;
      }

      if (moduleFilter !== 'all') {
        const mod = MODULES.find((m) => m.id === moduleFilter);
        if (mod) {
          const [start, end] = mod.lessonRange;
          const inModule = v.lessonIds.some((id) => id >= start && id <= end);
          if (!inModule) return false;
        }
      }

      return true;
    });
  }, [videos, search, statusFilter, moduleFilter, progressMap]);

  const handlePlayInline = async (video: YouTubeVideoRecord) => {
    setActiveVideo(video);
    setLastVideoId(video.videoId);
    setLastWatchedVideoId(video.videoId);
    const updated = await upsertVideoProgress(video.videoId, {
      status: 'watching',
      durationSeconds: video.durationSeconds,
    });
    setProgressMap((prev) => ({ ...prev, [video.videoId]: updated }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleComplete = async (video: YouTubeVideoRecord, nextStatus: VideoWatchStatus) => {
    const updated = await upsertVideoProgress(video.videoId, {
      status: nextStatus,
      durationSeconds: video.durationSeconds,
      watchedSeconds: nextStatus === 'completed' ? video.durationSeconds : 0,
    });
    setProgressMap((prev) => ({ ...prev, [video.videoId]: updated }));
  };

  const handleServerSync = async () => {
    setSyncLoading(true);
    setSyncMessage(null);
    try {
      const res = await syncYouTubePlaylistFromServer(BUNDLED_PLAYLIST_MANIFEST.playlistId, true);
      setSyncMessage(res.message);
      if (res.synced && res.videos) {
        setVideos(getActivePlaylistVideos());
        setIsCustomOverride(hasCustomVideoOverride());
      }
    } catch (err) {
      setSyncMessage(err instanceof Error ? err.message : 'Unable to sync playlist right now.');
    } finally {
      setSyncLoading(false);
    }
  };

  const handleApplyImport = () => {
    setImportError(null);
    setImportSuccess(null);
    const trimmed = importText.trim();
    if (!trimmed) {
      setImportError('Paste valid playlist JSON or CSV data before importing.');
      return;
    }
    try {
      const parsed =
        trimmed.startsWith('{') || trimmed.startsWith('[')
          ? parseVideoImportJSON(trimmed)
          : parseVideoImportCSV(trimmed);
      applyCustomVideoImport(parsed);
      setVideos(getActivePlaylistVideos());
      setIsCustomOverride(true);
      setImportSuccess(`Imported ${parsed.length} real YouTube videos locally on this device.`);
      setImportText('');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to parse playlist data.');
    }
  };

  const handleResetDefault = () => {
    resetCustomVideoImport();
    setVideos(getActivePlaylistVideos());
    setIsCustomOverride(false);
    setImportSuccess('Restored the metadata-matched 35-video CA Strategic Study playlist mapping.');
    setImportError(null);
  };

  const handleDownloadCsvTemplate = () => {
    const csv = buildSampleVideoImportCSV();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'engi-youtube-video-mapping-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <section className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 pb-6 border-b border-[#303034]">
        <div className="space-y-1.5 min-w-0">
          <p className="text-xs font-mono uppercase tracking-widest text-[#D6B15A]">
            {OFFICIAL_CHANNEL_NAME} · Official ECS Course
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#F2EBDD]">
            My Video Library
          </h1>
          <p className="text-sm text-[#A7A29A] max-w-xl">
            Complete {videos.length}-video ICAP English Communication Skills playlist in original order, topic-matched from video metadata to your 34 Engi Premium lectures.
          </p>
          <p className="text-xs font-mono text-[#E8D19A] tabular-nums">
            Video learning progress: {completedTotal} of {videos.length} completed.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
          <a
            href={OFFICIAL_PLAYLIST_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] transition-colors whitespace-nowrap"
          >
            <Film className="w-4 h-4 shrink-0" />
            <span>Watch the Complete CA Strategic Study ECS Playlist</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>

          <a
            href={OFFICIAL_YOUTUBE_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#18191C] border border-[#303034] hover:border-[#A98238] text-xs font-medium text-[#F2EBDD] whitespace-nowrap"
          >
            <span>Channel</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
          </a>
        </div>
      </section>

      {/* Active Embedded Player (Lazy Mounted on Selection) */}
      {activeVideo && (
        <section className="bg-[#18191C] border border-[#D6B15A]/60 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-mono text-[#D6B15A]">
                Playlist #{String(activeVideo.playlistPosition).padStart(2, '0')} · {activeVideo.topicTag}
                {activeVideo.duration ? ` · ${activeVideo.duration}` : ''}
              </p>
              <h2 className="font-display text-xl text-[#F2EBDD]">{activeVideo.title}</h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {activeVideo.lessonIds.map((lid) => (
                <button
                  key={lid}
                  type="button"
                  onClick={() => onOpenLesson(lid)}
                  className="px-3 py-1.5 rounded-lg bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#E8D19A] cursor-pointer"
                >
                  Open Lesson {String(lid).padStart(2, '0')} →
                </button>
              ))}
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
                    : 'bg-[#111214] border-[#303034] text-[#F2EBDD]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {progressMap[activeVideo.videoId]?.status === 'completed'
                    ? 'Completed'
                    : 'Mark Completed'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveVideo(null)}
                aria-label="Close active video player"
                className="p-1.5 rounded-lg text-[#A7A29A] hover:text-[#F2EBDD] hover:bg-[#202124] cursor-pointer"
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
        </section>
      )}

      {/* Continue Last Watched Video */}
      {lastWatchedVideo && !activeVideo && (
        <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#D6B15A]">
              Continue Where You Left Off
            </p>
            <p className="text-sm font-semibold text-[#F2EBDD] truncate">{lastWatchedVideo.title}</p>
            <p className="text-xs text-[#A7A29A]">
              Playlist #{String(lastWatchedVideo.playlistPosition).padStart(2, '0')} · {lastWatchedVideo.topicTag}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handlePlayInline(lastWatchedVideo)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Resume Video</span>
          </button>
        </section>
      )}

      {/* Search, Filter & Playlist Sync Bar */}
      <section className="bg-[#18191C] border border-[#303034] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-[#A7A29A] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search videos by title, grammar rule, email, or lesson..."
              aria-label="Search videos"
              className="w-full bg-[#111214] border border-[#303034] focus:border-[#D6B15A] rounded-xl pl-10 pr-4 py-2.5 text-xs text-[#F2EBDD] placeholder-[#A7A29A] focus:outline-none"
            />
          </div>

          <div className="md:col-span-4">
            <select
              aria-label="Filter videos by module"
              value={moduleFilter}
              onChange={(e) =>
                setModuleFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="w-full bg-[#111214] border border-[#303034] rounded-xl px-3 py-2.5 text-xs text-[#F2EBDD] focus:outline-none focus:border-[#D6B15A]"
            >
              <option value="all">All 6 Course Modules</option>
              {MODULES.map((m) => (
                <option key={m.id} value={m.id}>
                  Module 0{m.id}: {m.title.replace(/^Module \d — /, '')}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <button
              type="button"
              onClick={handleServerSync}
              disabled={syncLoading}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#111214] border border-[#303034] hover:border-[#A98238] text-xs font-medium text-[#F2EBDD] cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#D6B15A] ${syncLoading ? 'animate-spin' : ''}`} />
              <span>Sync API</span>
            </button>
            <button
              type="button"
              onClick={() => setShowImportPanel((v) => !v)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-medium cursor-pointer whitespace-nowrap ${
                showImportPanel
                  ? 'bg-[#202124] border-[#D6B15A] text-[#E8D19A]'
                  : 'bg-[#111214] border-[#303034] hover:border-[#A98238] text-[#F2EBDD]'
              }`}
            >
              <Upload className="w-3.5 h-3.5 text-[#D6B15A]" />
              <span>Import Map</span>
            </button>
          </div>
        </div>

        {/* Status Filter Segmented Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${videos.length})` },
                { id: 'not_started', label: 'Not Started' },
                { id: 'watching', label: 'Watching' },
                { id: 'completed', label: `Completed (${completedTotal})` },
                { id: 'supplementary', label: 'Supplementary' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-[#D6B15A] text-[#090A0D] font-semibold'
                    : 'bg-[#111214] border border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <span className="text-xs text-[#A7A29A] tabular-nums">
            Showing {filteredVideos.length} of {videos.length} videos
          </span>
        </div>

        {syncMessage && (
          <div className="rounded-xl bg-[#111214] border border-[#303034] p-3 text-xs text-[#E8D19A]">
            {syncMessage}
          </div>
        )}

        {/* JSON / CSV Playlist Import Panel */}
        {showImportPanel && (
          <div className="bg-[#111214] border border-[#303034] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#F2EBDD]">
                  Import or Update Video Mapping (JSON / CSV)
                </h3>
                <p className="text-xs text-[#A7A29A]">
                  Paste updated playlist JSON or CSV rows with real YouTube video IDs to refresh local mappings anytime.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadCsvTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#A98238] text-xs text-[#F2EBDD] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#D6B15A]" />
                  <span>CSV Template</span>
                </button>
                {isCustomOverride && (
                  <button
                    type="button"
                    onClick={handleResetDefault}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18191C] border border-[#303034] hover:border-[#CF6666] text-xs text-[#A7A29A] hover:text-[#F2EBDD] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore Default</span>
                  </button>
                )}
              </div>
            </div>

            <textarea
              rows={4}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder='Paste JSON array or CSV rows (e.g. playlistPosition,videoId,title,duration,lessonIds,topicTag,matchStatus)...'
              className="w-full bg-[#18191C] border border-[#303034] rounded-xl p-3 text-xs font-mono text-[#F2EBDD] placeholder-[#A7A29A]/60 focus:outline-none focus:border-[#D6B15A]"
            />

            {importError && <p className="text-xs text-[#CF6666]">{importError}</p>}
            {importSuccess && <p className="text-xs text-[#43A779]">{importSuccess}</p>}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleApplyImport}
                className="px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] cursor-pointer"
              >
                Import Mapping Locally
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Videos Grid */}
      {filteredVideos.length === 0 ? (
        <div className="bg-[#18191C] border border-[#303034] rounded-2xl p-8 text-center space-y-2">
          <p className="text-sm font-medium text-[#F2EBDD]">No videos match your current filter.</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setStatusFilter('all');
              setModuleFilter('all');
            }}
            className="text-xs text-[#D6B15A] hover:underline cursor-pointer"
          >
            Clear all filters
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredVideos.map((v) => (
            <YouTubeVideoCard
              key={v.videoId}
              video={v}
              progress={progressMap[v.videoId]}
              isSelected={activeVideo?.videoId === v.videoId}
              onPlayInline={handlePlayInline}
              onToggleComplete={handleToggleComplete}
              onOpenLesson={onOpenLesson}
              showLessonLinks
            />
          ))}
        </section>
      )}
    </div>
  );
}
