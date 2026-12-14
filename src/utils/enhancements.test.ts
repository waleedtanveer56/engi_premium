import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_LESSONS } from '../content/lessons';
import {
  buildLessonSpeechSections,
  chunkTextForSpeech,
  flattenSectionsToChunks,
} from '../services/speechService';
import {
  BUNDLED_PLAYLIST_MANIFEST,
  extractYouTubeVideoId,
  getVideosForLesson,
  OFFICIAL_PLAYLIST_ID,
  OFFICIAL_PLAYLIST_URL,
  OFFICIAL_WHATSAPP_CHANNEL_URL,
  OFFICIAL_YOUTUBE_CHANNEL_URL,
  parseVideoImportCSV,
  parseVideoImportJSON,
} from '../services/videoMappingService';

test('chunkTextForSpeech splits long lectures into clean chunks under maxChars', () => {
  const longText = Array.from({ length: 40 }, (_, i) => `Sentence number ${i + 1} explains an important ICAP ECS grammar rule clearly.`).join(' ');
  const chunks = chunkTextForSpeech(longText, 900);
  assert.ok(chunks.length >= 3, 'Expected multiple speech chunks for long lecture');
  for (const ch of chunks) {
    assert.ok(ch.length <= 900, `Chunk exceeded maxChars: ${ch.length}`);
    assert.ok(ch.length > 0);
  }
});

test('buildLessonSpeechSections builds Full and Revision scripts cleanly for all 34 lessons', () => {
  assert.equal(ALL_LESSONS.length, 34);
  for (const lesson of ALL_LESSONS) {
    const fullSections = buildLessonSpeechSections(lesson, 'full');
    assert.ok(fullSections.length >= 3, `Lesson ${lesson.id} should produce structured speech sections`);
    const chunks = flattenSectionsToChunks(fullSections, 1000);
    assert.ok(chunks.length >= 3);

    const revSections = buildLessonSpeechSections(lesson, 'revision');
    assert.equal(revSections.length, 1);
    assert.ok(revSections[0].text.includes(lesson.numberLabel));
  }
});

test('official CA Strategic Study playlist manifest has 35 real videos in original order with accurate topic mappings', () => {
  assert.equal(BUNDLED_PLAYLIST_MANIFEST.playlistId, OFFICIAL_PLAYLIST_ID);
  assert.equal(OFFICIAL_PLAYLIST_URL, 'https://youtube.com/playlist?list=PLTklZZXwyuiI');
  assert.equal(OFFICIAL_YOUTUBE_CHANNEL_URL, 'https://youtube.com/@castrategystudy');
  assert.equal(OFFICIAL_WHATSAPP_CHANNEL_URL, 'https://whatsapp.com/channel/0029VbDTg05DTkK0iQX6Lf3D');
  assert.equal(BUNDLED_PLAYLIST_MANIFEST.videos.length, 35);

  // Verify original playlist ordering (1..35) and valid 11-char IDs
  BUNDLED_PLAYLIST_MANIFEST.videos.forEach((v, idx) => {
    assert.equal(v.playlistPosition, idx + 1);
    assert.match(v.videoId, /^[A-Za-z0-9_-]{11}$/);
    assert.ok(
      v.matchStatus === 'metadata_matched' || v.matchStatus === 'supplementary',
      `Unexpected matchStatus ${v.matchStatus} on video ${v.videoId}`
    );
  });

  // Verify key subject-accurate mappings (not naive 1-to-1 position matching!)
  const l4 = getVideosForLesson(4);
  assert.ok(l4.some((v) => v.videoId === '-WOZZdhLWEM' && /Articles/i.test(v.title)));

  const l30 = getVideosForLesson(30);
  assert.ok(l30.some((v) => v.videoId === 'pBHlEwFFMkc' && /Informal Email/i.test(v.title)));

  const l31 = getVideosForLesson(31);
  assert.ok(l31.some((v) => v.videoId === 'bT1MkydIdcw' && /Formal Email/i.test(v.title)));

  // Lesson 11 (Adjectives/Adverbs) intentionally unforced
  const l11 = getVideosForLesson(11);
  assert.equal(l11.length, 0);
});

test('extractYouTubeVideoId and CSV/JSON video importers parse valid inputs and reject invalid inputs', () => {
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=A_selpRD1lE'), 'A_selpRD1lE');
  assert.equal(extractYouTubeVideoId('https://youtu.be/pBHlEwFFMkc'), 'pBHlEwFFMkc');
  assert.equal(extractYouTubeVideoId('zL4O_RDpvIc'), 'zL4O_RDpvIc');
  assert.equal(extractYouTubeVideoId('invalid-id'), null);

  const csv = [
    'playlistPosition,videoId,title,duration,lessonIds,topicTag,matchStatus',
    '1,A_selpRD1lE,"Grammar Basics, Parts of Speech",6:29,"3",Grammar,verified',
  ].join('\n');
  const parsedCsv = parseVideoImportCSV(csv);
  assert.equal(parsedCsv.length, 1);
  assert.equal(parsedCsv[0].videoId, 'A_selpRD1lE');
  assert.deepEqual(parsedCsv[0].lessonIds, [3]);
  assert.equal(parsedCsv[0].matchStatus, 'metadata_matched');

  const json = JSON.stringify([
    { playlistPosition: 2, url: 'https://youtu.be/pBHlEwFFMkc', title: 'Informal Email', lessonIds: [30] },
  ]);
  const parsedJson = parseVideoImportJSON(json);
  assert.equal(parsedJson.length, 1);
  assert.equal(parsedJson[0].videoId, 'pBHlEwFFMkc');
  assert.deepEqual(parsedJson[0].lessonIds, [30]);
});
