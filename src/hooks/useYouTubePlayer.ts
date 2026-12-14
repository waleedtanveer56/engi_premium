import { useEffect, useRef, useState } from 'react';

interface YTPlayerInstance {
  destroy?: () => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
}

interface YTGlobal {
  Player: new (
    el: HTMLElement,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: () => void;
        onStateChange?: (ev: { data: number }) => void;
        onError?: (ev: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTGlobal> | null = null;

function loadYouTubeIframeAPI(): Promise<YTGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTGlobal>((resolve, reject) => {
    const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    const timeout = window.setTimeout(() => {
      ytApiPromise = null;
      reject(new Error('YouTube Player API timed out'));
    }, 10000);

    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeout);
      if (prevCallback) prevCallback();
      if (window.YT) {
        resolve(window.YT);
      } else {
        ytApiPromise = null;
        reject(new Error('YouTube Player API failed to initialize'));
      }
    };

    if (!existingScript) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => {
        window.clearTimeout(timeout);
        ytApiPromise = null;
        reject(new Error('Failed to load YouTube Player API'));
      };
      document.head.appendChild(tag);
    }
  });

  return ytApiPromise;
}

export interface UseYouTubePlayerOptions {
  videoId: string;
  active: boolean;
  onStartWatching?: () => void;
  onProgressTick?: (watchedSeconds: number, durationSeconds: number) => void;
  onEnded?: () => void;
}

export function useYouTubePlayer({
  videoId,
  active,
  onStartWatching,
  onProgressTick,
  onEnded,
}: UseYouTubePlayerOptions) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const callbacksRef = useRef({ onStartWatching, onProgressTick, onEnded });
  callbacksRef.current = { onStartWatching, onProgressTick, onEnded };

  const [ready, setReady] = useState(false);
  const [embedBlocked, setEmbedBlocked] = useState(false);
  const [useSimpleIframe, setUseSimpleIframe] = useState(false);

  useEffect(() => {
    if (!active) {
      setReady(false);
      setEmbedBlocked(false);
      setUseSimpleIframe(false);
      return;
    }

    let cancelled = false;
    let pollTimer: number | null = null;

    const mountPlayer = async () => {
      try {
        const YT = await loadYouTubeIframeAPI();
        if (cancelled || !containerRef.current) return;

        // Clear any previous inner node before mounting
        containerRef.current.innerHTML = '';
        const mountNode = document.createElement('div');
        mountNode.style.width = '100%';
        mountNode.style.height = '100%';
        containerRef.current.appendChild(mountNode);

        playerRef.current = new YT.Player(mountNode, {
          videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 0,
            rel: 0,
            modestbranding: 1,
            fs: 1,
            playsinline: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (!cancelled) setReady(true);
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              // 1 = PLAYING, 0 = ENDED
              if (ev.data === 1) {
                callbacksRef.current.onStartWatching?.();
                if (!pollTimer) {
                  pollTimer = window.setInterval(() => {
                    const p = playerRef.current;
                    if (!p?.getCurrentTime) return;
                    const cur = Math.floor(p.getCurrentTime() || 0);
                    const dur = Math.floor(p.getDuration?.() || 0);
                    if (cur > 0) {
                      callbacksRef.current.onProgressTick?.(cur, dur);
                    }
                  }, 15000);
                }
              } else if (ev.data === 0) {
                if (pollTimer) {
                  window.clearInterval(pollTimer);
                  pollTimer = null;
                }
                callbacksRef.current.onEnded?.();
              } else if (pollTimer) {
                window.clearInterval(pollTimer);
                pollTimer = null;
              }
            },
            onError: (ev) => {
              if (cancelled) return;
              // 100 = not found, 101/150 = embedding disabled by owner
              if (ev.data === 100 || ev.data === 101 || ev.data === 150) {
                setEmbedBlocked(true);
              } else {
                setUseSimpleIframe(true);
              }
            },
          },
        });
      } catch {
        // If IFrame API script is blocked or slow, gracefully fall back to standard lazy iframe
        if (!cancelled) {
          setUseSimpleIframe(true);
          setReady(true);
        }
      }
    };

    mountPlayer();

    return () => {
      cancelled = true;
      if (pollTimer) window.clearInterval(pollTimer);
      try {
        playerRef.current?.destroy?.();
      } catch {
        // ignore destroy errors
      }
      playerRef.current = null;
    };
  }, [active, videoId]);

  return {
    containerRef,
    ready,
    embedBlocked,
    useSimpleIframe,
  };
}
