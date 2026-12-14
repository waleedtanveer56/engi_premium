import rawManifest from '../content/youtubeVideoMap.json';
import {
  clearCustomVideoMapOverride,
  getCustomVideoMapOverride,
  saveCustomVideoMapOverride,
} from '../storage/preferences';
import type { VideoMatchStatus, YouTubePlaylistManifest, YouTubeVideoRecord } from '../types';

export const OFFICIAL_CHANNEL_NAME = 'CA Strategic Study';
export const OFFICIAL_YOUTUBE_CHANNEL_URL = 'https://youtube.com/@castrategystudy';
export const OFFICIAL_PLAYLIST_ID = 'PLTklZZXwyuiI';
export const OFFICIAL_PLAYLIST_URL = 'https://youtube.com/playlist?list=PLTklZZXwyuiI';
export const OFFICIAL_WHATSAPP_CHANNEL_URL = 'https://whatsapp.com/channel/0029VbDTg05DTkK0iQX6Lf3D';

export const BUNDLED_PLAYLIST_MANIFEST = rawManifest as YouTubePlaylistManifest;

export function getActivePlaylistVideos(): YouTubeVideoRecord[] {
  const custom = typeof window !== 'undefined' ? getCustomVideoMapOverride() : null;
  const source = custom && custom.length > 0 ? custom : BUNDLED_PLAYLIST_MANIFEST.videos;
  return [...source].sort((a, b) => a.playlistPosition - b.playlistPosition);
}

export function hasCustomVideoOverride(): boolean {
  if (typeof window === 'undefined') return false;
  const custom = getCustomVideoMapOverride();
  return Boolean(custom && custom.length > 0);
}

export function getVideosForLesson(lessonId: number, videos = getActivePlaylistVideos()): YouTubeVideoRecord[] {
  return videos.filter((v) => v.lessonIds.includes(lessonId));
}

export function getSupplementaryVideos(videos = getActivePlaylistVideos()): YouTubeVideoRecord[] {
  return videos.filter((v) => v.matchStatus === 'supplementary' || v.lessonIds.length === 0);
}

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const vParam = parsed.searchParams.get('v');
    if (vParam && /^[A-Za-z0-9_-]{11}$/.test(vParam)) return vParam;
    const segments = parsed.pathname.split('/').filter(Boolean);
    const candidate = segments[segments.length - 1];
    if (candidate && /^[A-Za-z0-9_-]{11}$/.test(candidate)) return candidate;
  } catch {
    const m = trimmed.match(/(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{11})/);
    if (m) return m[1];
  }
  return null;
}

function parseLessonIdsList(raw: unknown): number[] {
  if (Array.isArray(raw)) {
    return raw
      .map((n) => Number(n))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 34);
  }
  if (typeof raw === 'string') {
    return raw
      .split(/[;|,\s]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 34);
  }
  if (typeof raw === 'number' && Number.isInteger(raw) && raw >= 1 && raw <= 34) {
    return [raw];
  }
  return [];
}

function normalizeMatchStatus(val: unknown, lessonIds: number[]): VideoMatchStatus {
  if (val === 'verified') {
    return 'metadata_matched';
  }
  if (
    val === 'metadata_matched' ||
    val === 'content_reviewed' ||
    val === 'needs_review' ||
    val === 'supplementary' ||
    val === 'unavailable'
  ) {
    return val;
  }
  return lessonIds.length > 0 ? 'metadata_matched' : 'supplementary';
}

export function parseVideoImportJSON(rawJson: string): YouTubeVideoRecord[] {
  const parsed = JSON.parse(rawJson) as unknown;
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { videos?: unknown[] }).videos)
    ? (parsed as { videos: unknown[] }).videos
    : null;

  if (!list || list.length === 0) {
    throw new Error('JSON must be a non-empty array of video entries or an object with a "videos" array.');
  }

  const out: YouTubeVideoRecord[] = [];
  list.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const rec = item as Record<string, unknown>;
    const rawId = String(rec.videoId || rec.url || '');
    const videoId = extractYouTubeVideoId(rawId);
    const title = String(rec.title || '').trim();
    if (!videoId || !title) return;

    const lessonIds = parseLessonIdsList(rec.lessonIds ?? rec.lessons);
    out.push({
      videoId,
      playlistPosition: Number(rec.playlistPosition ?? rec.position ?? idx + 1) || idx + 1,
      title,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      thumbnail: String(rec.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`),
      duration: String(rec.duration || ''),
      durationSeconds: Number(rec.durationSeconds || 0) || 0,
      publishedAt: rec.publishedAt ? String(rec.publishedAt) : null,
      description: String(rec.description || ''),
      availability:
        rec.availability === 'private' || rec.availability === 'unavailable' ? rec.availability : 'public',
      embeddable: rec.embeddable !== false,
      lessonIds,
      matchStatus: normalizeMatchStatus(rec.matchStatus, lessonIds),
      topicTag: String(rec.topicTag || 'ECS Course Video'),
      matchNote: rec.matchNote ? String(rec.matchNote) : undefined,
    });
  });

  if (out.length === 0) {
    throw new Error('No valid YouTube video entries (with valid 11-character videoId and title) were found.');
  }
  return out;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseVideoImportCSV(rawCsv: string): YouTubeVideoRecord[] {
  const lines = rawCsv
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error('CSV must contain a header row and at least one video row.');
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idxOf = (...names: string[]) => headers.findIndex((h) => names.includes(h));

  const iPos = idxOf('playlistposition', 'position', 'pos');
  const iId = idxOf('videoid', 'video_id', 'id', 'url');
  const iTitle = idxOf('title');
  const iDur = idxOf('duration');
  const iLessons = idxOf('lessonids', 'lesson_ids', 'lessons');
  const iTopic = idxOf('topictag', 'topic');
  const iStatus = idxOf('matchstatus', 'status');

  if (iId < 0 || iTitle < 0) {
    throw new Error('CSV header must include at least "videoId" (or "url") and "title" columns.');
  }

  const out: YouTubeVideoRecord[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = splitCsvLine(lines[r]);
    const videoId = extractYouTubeVideoId(cols[iId] || '');
    const title = (cols[iTitle] || '').trim();
    if (!videoId || !title) continue;

    const lessonIds = iLessons >= 0 ? parseLessonIdsList(cols[iLessons]) : [];
    out.push({
      videoId,
      playlistPosition: iPos >= 0 ? Number(cols[iPos]) || r : r,
      title,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      duration: iDur >= 0 ? cols[iDur] || '' : '',
      durationSeconds: 0,
      publishedAt: null,
      description: '',
      availability: 'public',
      embeddable: true,
      lessonIds,
      matchStatus: normalizeMatchStatus(iStatus >= 0 ? cols[iStatus] : undefined, lessonIds),
      topicTag: (iTopic >= 0 && cols[iTopic]) || 'ECS Course Video',
    });
  }

  if (out.length === 0) {
    throw new Error('No valid YouTube rows found in CSV. Ensure videoId is a valid 11-character ID or YouTube URL.');
  }
  return out;
}

export function applyCustomVideoImport(videos: YouTubeVideoRecord[]): void {
  saveCustomVideoMapOverride(videos);
}

export function resetCustomVideoImport(): void {
  clearCustomVideoMapOverride();
}

export function buildSampleVideoImportCSV(): string {
  const header = 'playlistPosition,videoId,title,duration,lessonIds,topicTag,matchStatus';
  const rows = BUNDLED_PLAYLIST_MANIFEST.videos.slice(0, 4).map((v) => {
    const safeTitle = `"${v.title.replace(/"/g, '""')}"`;
    const safeTopic = `"${v.topicTag.replace(/"/g, '""')}"`;
    return `${v.playlistPosition},${v.videoId},${safeTitle},${v.duration},"${v.lessonIds.join(';')}",${safeTopic},${v.matchStatus}`;
  });
  return [header, ...rows].join('\n');
}
