import { ExternalLink, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { useYouTubePlayer } from '../hooks/useYouTubePlayer';
import type { YouTubeVideoRecord } from '../types';

interface Props {
  video: YouTubeVideoRecord;
  onStartWatching?: () => void;
  onProgressTick?: (watchedSeconds: number, durationSeconds: number) => void;
  onEnded?: () => void;
}

export function YouTubeVideoPlayer({ video, onStartWatching, onProgressTick, onEnded }: Props) {
  const isOnline = useOnlineStatus();
  const canEmbed = isOnline && video.availability === 'public' && video.embeddable;

  const { containerRef, embedBlocked, useSimpleIframe } = useYouTubePlayer({
    videoId: video.videoId,
    active: canEmbed,
    onStartWatching,
    onProgressTick,
    onEnded,
  });

  if (!isOnline) {
    return (
      <div className="aspect-video w-full rounded-xl bg-[#111214] border border-[#303034] flex flex-col items-center justify-center p-6 text-center space-y-3">
        <WifiOff className="w-6 h-6 text-[#D69B44]" />
        <p className="text-sm font-medium text-[#F2EBDD]">
          YouTube video playback requires an internet connection.
        </p>
        <p className="text-xs text-[#A7A29A] max-w-md">
          You can continue reading this lecture or listening offline with Engi Listen until you reconnect.
        </p>
      </div>
    );
  }

  if (video.availability !== 'public') {
    return (
      <div className="aspect-video w-full rounded-xl bg-[#111214] border border-[#303034] flex flex-col items-center justify-center p-6 text-center space-y-3">
        <p className="text-sm font-medium text-[#F2EBDD]">
          This video is currently unavailable on YouTube.
        </p>
        <a
          href={video.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#202124] border border-[#303034] hover:border-[#D6B15A] text-xs font-medium text-[#E8D19A] transition-colors"
        >
          <span>Check on YouTube</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    );
  }

  if (!video.embeddable || embedBlocked) {
    return (
      <div className="aspect-video w-full rounded-xl bg-[#111214] border border-[#303034] flex flex-col items-center justify-center p-6 text-center space-y-3">
        <p className="text-sm font-medium text-[#F2EBDD]">
          Video cannot be played inside Engi. Watch it directly on YouTube.
        </p>
        <a
          href={video.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] transition-colors"
        >
          <span>Watch on YouTube</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    );
  }

  return (
    <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-[#090A0D] border border-[#303034]">
      {useSimpleIframe ? (
        <iframe
          className="w-full h-full border-0"
          src={`https://www.youtube.com/embed/${video.videoId}?rel=0&modestbranding=1`}
          title={video.title}
          loading="lazy"
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => onStartWatching?.()}
        />
      ) : (
        <div ref={containerRef} className="w-full h-full" />
      )}
    </div>
  );
}
