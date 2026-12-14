import type { YouTubeVideoRecord } from '../types';
import { authenticatedFetch } from './authApiClient';
import {
  applyCustomVideoImport,
  BUNDLED_PLAYLIST_MANIFEST,
  OFFICIAL_PLAYLIST_ID,
} from './videoMappingService';

export interface YouTubeSyncResult {
  synced: boolean;
  source: string;
  apiKeyConfigured: boolean;
  totalVideos: number;
  message: string;
  videos?: YouTubeVideoRecord[];
}

export async function syncYouTubePlaylistFromServer(
  playlistId = OFFICIAL_PLAYLIST_ID,
  forceRefresh = false
): Promise<YouTubeSyncResult> {
  const url = `/api/youtube/playlist?playlistId=${encodeURIComponent(playlistId)}${forceRefresh ? '&refresh=1' : ''}`;
  const resp = await authenticatedFetch(url);
  const data = (await resp.json()) as {
    source?: string;
    apiKeyConfigured?: boolean;
    totalVideos?: number;
    message?: string;
    videos?: Array<{
      videoId: string;
      playlistPosition: number;
      title: string;
      url: string;
      thumbnail: string;
      duration: string;
      durationSeconds: number;
      publishedAt: string | null;
      description: string;
      availability: 'public' | 'private' | 'unavailable';
      embeddable: boolean;
    }>;
  };

  if (!resp.ok) {
    throw new Error(data.message || 'Unable to synchronize YouTube playlist right now.');
  }

  if (data.apiKeyConfigured && Array.isArray(data.videos) && data.videos.length > 0) {
    // Preserve metadata-matched lesson mappings from bundled manifest when videoId matches
    const existingById = new Map(BUNDLED_PLAYLIST_MANIFEST.videos.map((v) => [v.videoId, v]));
    const merged: YouTubeVideoRecord[] = data.videos.map((v) => {
      const known = existingById.get(v.videoId);
      return {
        ...v,
        lessonIds: known?.lessonIds ?? [],
        matchStatus:
          v.availability !== 'public'
            ? 'unavailable'
            : known?.matchStatus ?? 'needs_review',
        topicTag: known?.topicTag ?? 'ECS Course Video',
        matchNote: known?.matchNote,
      };
    });
    applyCustomVideoImport(merged);
    return {
      synced: true,
      source: data.source || 'youtube_data_api_v3',
      apiKeyConfigured: true,
      totalVideos: merged.length,
      message: `Synchronized ${merged.length} videos from YouTube Data API v3.`,
      videos: merged,
    };
  }

  return {
    synced: false,
    source: data.source || 'bundled_metadata_manifest',
    apiKeyConfigured: Boolean(data.apiKeyConfigured),
    totalVideos: BUNDLED_PLAYLIST_MANIFEST.videos.length,
    message:
      data.message ||
      `Using bundled metadata-matched manifest (${BUNDLED_PLAYLIST_MANIFEST.videos.length} videos from playlist ${playlistId}).`,
  };
}
