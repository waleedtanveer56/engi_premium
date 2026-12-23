import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { handleApiRequest } from '../../server/api';
import { KB_CATEGORIES, KNOWLEDGE_BASE_ARTICLES } from '../content/knowledge-base';
import { ALL_LESSONS } from '../content/lessons';
import { buildStaticMistakeExplanation } from '../services/explanationService';
import {
  getPopularKnowledgeBaseArticles,
  searchKnowledgeBase,
} from '../services/knowledgeBaseService';
import {
  computeChecklistCompletion,
  filterReferenceItems,
  getChecklistForPart,
} from '../services/referenceLibraryService';
import { generateStudyRecommendations } from '../services/studyPlannerService';
import { validateBackupPayload } from './scoring';

import firebaseConfig from '../../firebase-applet-config.json';
import { type KVNamespaceLike, type WorkerApiEnv } from '../../server/api';
import { getProtectedCourseBundle } from '../../server/courseContent';
import type { JwkKey } from '../../server/firebaseJwt';
import { setProtectedCourseBundle } from '../services/protectedContentStore';

setProtectedCourseBundle(getProtectedCourseBundle());

function createMemoryKv(): KVNamespaceLike {
  const store = new Map<string, string>();
  return {
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
    async list(options?: { prefix?: string }) {
      const prefix = options?.prefix || '';
      const keys = Array.from(store.keys())
        .filter((k) => k.startsWith(prefix))
        .map((name) => ({ name }));
      return { keys, list_complete: true };
    },
  };
}

function toBase64Url(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function createTestAuthFixture(email = 'student@example.com') {
  const { publicKey, privateKey } = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );
  const jwk = (await crypto.subtle.exportKey('jwk', publicKey)) as JwkKey;
  jwk.kid = 'test-key-1';
  jwk.alg = 'RS256';
  jwk.use = 'sig';

  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: 'RS256', kid: 'test-key-1', typ: 'JWT' }));
  const payload = toBase64Url(
    JSON.stringify({
      iss: `https://securetoken.google.com/${firebaseConfig.projectId}`,
      aud: firebaseConfig.projectId,
      sub: 'uid-test-student',
      email,
      email_verified: true,
      iat: now - 10,
      exp: now + 3600,
      auth_time: now - 10,
    })
  );
  const signingInput = new TextEncoder().encode(`${header}.${payload}`);
  const sigBuffer = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, signingInput);
  const token = `${header}.${payload}.${toBase64Url(new Uint8Array(sigBuffer))}`;

  const kv = createMemoryKv();
  await kv.put(
    `approved:${email}`,
    JSON.stringify({
      email,
      status: 'approved',
      addedBy: 'admin@example.com',
      addedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })
  );

  const baseEnv: WorkerApiEnv = {
    APPROVED_STUDENTS_KV: kv,
    REQUIRE_ADMIN_DEVICE: 'false',
    tokenVerifierOptions: {
      jwks: [jwk],
      nowSeconds: now,
    },
  };

  return { token, baseEnv };
}

describe('AI-Free Cloudflare Worker / Express API Handler', () => {
  it('serves public /api/health, blocks unauthenticated private calls, and keeps authenticated licence + YouTube endpoints working without AI', async () => {
    const { token, baseEnv } = await createTestAuthFixture();

    const healthRes = await handleApiRequest(new Request('https://engi.example.com/api/health'), {
      ...baseEnv,
      NODE_ENV: 'production',
      ENGI_LICENCE_SECRET: 'SECRET-CODE-99',
    });
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as Record<string, unknown>;
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.mode, 'ai_free_deterministic');
    assert.equal(healthJson.aiEnabled, false);
    assert.equal(healthJson.authRequired, true);
    assert.equal(JSON.stringify(healthJson).includes('SECRET-CODE-99'), false);
    assert.equal(JSON.stringify(healthJson).toLowerCase().includes('gemini'), false);

    // Unauthenticated API requests must fail closed with 401
    const unauthYt = await handleApiRequest(
      new Request('https://engi.example.com/api/youtube/playlist'),
      baseEnv
    );
    assert.equal(unauthYt.status, 401);

    // All 5 removed AI endpoints reject unauthenticated with 401 and return 404 when authenticated
    const removedEndpoints = [
      '/api/ai/ask',
      '/api/ai/evaluate-writing',
      '/api/ai/explain-mistake',
      '/api/ai/rewrite',
      '/api/ai/study-coach',
    ];
    for (const path of removedEndpoints) {
      const unauthRes = await handleApiRequest(
        new Request(`https://engi.example.com${path}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ question: 'test' }),
        }),
        baseEnv
      );
      assert.equal(unauthRes.status, 401, `Expected 401 for unauthenticated ${path}`);

      const authRes = await handleApiRequest(
        new Request(`https://engi.example.com${path}`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ question: 'test' }),
        }),
        baseEnv
      );
      assert.equal(authRes.status, 404, `Expected 404 on removed endpoint ${path}`);
    }

    // Licence verification must continue working for authenticated approved students
    const licensedRes = await handleApiRequest(
      new Request('https://engi.example.com/api/licence/verify', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ code: 'secret-code-99' }),
      }),
      { ...baseEnv, ENGI_LICENCE_SECRET: 'SECRET-CODE-99' }
    );
    assert.equal(licensedRes.status, 200);
    assert.equal(((await licensedRes.json()) as { mode: string }).mode, 'licensed');

    // Hardcoded demo shortcuts must be rejected (503 when unconfigured, 401 when secret is set)
    for (const demoCode of ['ENGI-DEMO-2026', 'ICAP-ECS-TRIAL', 'ENGI-PREVIEW']) {
      const unconfiguredRes = await handleApiRequest(
        new Request('https://engi.example.com/api/licence/verify', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ code: demoCode }),
        }),
        baseEnv
      );
      assert.equal(unconfiguredRes.status, 503);

      const rejectedRes = await handleApiRequest(
        new Request('https://engi.example.com/api/licence/verify', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ code: demoCode }),
        }),
        { ...baseEnv, ENGI_LICENCE_SECRET: 'SECRET-CODE-99' }
      );
      assert.equal(rejectedRes.status, 401);
    }

    const badLicence = await handleApiRequest(
      new Request('https://engi.example.com/api/licence/verify', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ code: 'WRONG-CODE' }),
      }),
      { ...baseEnv, ENGI_LICENCE_SECRET: 'SECRET-CODE-99' }
    );
    assert.equal(badLicence.status, 401);

    // YouTube playlist manifest endpoint must continue working for authenticated approved students
    const ytRes = await handleApiRequest(
      new Request('https://engi.example.com/api/youtube/playlist', {
        headers: { authorization: `Bearer ${token}` },
      }),
      baseEnv
    );
    assert.equal(ytRes.status, 200);
    assert.equal(((await ytRes.json()) as { source: string }).source, 'bundled_metadata_manifest');
  });

  it('matches GET /api/admin/allowlist?q= against student fullName even when not in email', async () => {
    const { token, baseEnv } = await createTestAuthFixture('admin@example.com');
    const adminEnv: WorkerApiEnv = {
      ...baseEnv,
      ADMIN_EMAILS: 'admin@example.com',
      DEVICE_ENFORCEMENT_MODE: 'off',
    };
    await adminEnv.APPROVED_STUDENTS_KV!.put(
      'approved:candidate99@example.com',
      JSON.stringify({
        email: 'candidate99@example.com',
        fullName: 'Zainab Tariq',
        status: 'approved',
        addedBy: 'admin@example.com',
        addedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
    );

    const res = await handleApiRequest(
      new Request('https://engi.example.com/api/admin/allowlist?q=zainab', {
        headers: { authorization: `Bearer ${token}` },
      }),
      adminEnv
    );
    assert.equal(res.status, 200);
    const body = (await res.json()) as { total: number; entries: Array<{ email: string; fullName?: string }> };
    assert.equal(body.total, 1);
    assert.equal(body.entries[0].email, 'candidate99@example.com');
    assert.equal(body.entries[0].fullName, 'Zainab Tariq');
  });
});

describe('Knowledge Base Search & Content Structure', () => {
  it('covers all 8 required Knowledge Base categories and ranks relevant articles & lessons', () => {
    assert.equal(KB_CATEGORIES.length, 8);
    const categoriesWithArticles = new Set(KNOWLEDGE_BASE_ARTICLES.map((a) => a.category));
    for (const cat of KB_CATEGORIES) {
      assert.ok(
        categoriesWithArticles.has(cat.id),
        `Expected Knowledge Base articles in category "${cat.id}"`
      );
    }

    const formalResults = searchKnowledgeBase('formal email', 'all');
    assert.ok(formalResults.length >= 2);
    assert.equal(formalResults[0].type, 'article');
    assert.match(formalResults[0].title, /Formal Email/i);

    const categoryFiltered = searchKnowledgeBase('tense', 'grammar');
    assert.ok(categoryFiltered.length >= 1);
    assert.ok(
      categoryFiltered.every(
        (r) =>
          (r.type === 'article' && r.article?.category === 'grammar') ||
          (r.type === 'lesson' && r.lesson?.skill === 'grammar')
      )
    );

    const popular = getPopularKnowledgeBaseArticles();
    assert.ok(popular.length >= 4);
  });
});

describe('Static Mistake Explanations (No Fabrication)', () => {
  it('resolves lesson examples, Urdu clarification, and an unseen related practice item for curriculum MCQs', () => {
    const sampleLesson = ALL_LESSONS.find((l) => l.id === 5)!;
    const sampleQ = sampleLesson.guidedPractice[0];
    const wrongIdx = sampleQ.options.findIndex((_, idx) => idx !== sampleQ.correctIndex);

    const details = buildStaticMistakeExplanation({
      questionId: sampleQ.id,
      questionText: sampleQ.prompt,
      studentAnswer: sampleQ.options[wrongIdx],
      correctAnswer: sampleQ.options[sampleQ.correctIndex],
      storedExplanation: sampleQ.explanation,
      ruleTested: sampleQ.ruleTested,
      topic: sampleQ.topic,
      skill: sampleQ.skill,
      lessonId: sampleLesson.id,
    });

    assert.equal(details.hasRuleMetadata, true);
    assert.equal(details.correctAnswer, sampleQ.options[sampleQ.correctIndex]);
    assert.ok(details.urduClarification && details.urduClarification.length > 0);
    assert.ok(details.workedExample);
    assert.ok(details.commonMistakeTip);
    if (details.relatedPracticeQuestion) {
      assert.notEqual(details.relatedPracticeQuestion.id, sampleQ.id);
    }
  });

  it('flags missing rule metadata transparently without fabricating rules', () => {
    const details = buildStaticMistakeExplanation({
      questionId: 'unknown-archived-id',
      questionText: 'Archived sample prompt',
      studentAnswer: 'Option A',
      correctAnswer: 'Option B',
      topic: 'General Grammar',
      skill: 'grammar',
      lessonId: 3,
    });

    assert.equal(details.hasRuleMetadata, false);
    assert.match(details.storedExplanation, /No stored explanation/i);
    assert.match(details.ruleTested, /not tagged/i);
  });
});

describe('Rule-Based Study Planner & Reference Library', () => {
  it('generates deterministic priority recommendations based on weak scores, repeated errors, and writing drafts', () => {
    const report = generateStudyRecommendations({
      lessonProgress: [
        {
          lessonId: 1,
          visited: true,
          readCompleted: true,
          guidedCompleted: true,
          independentCompleted: true,
          quizCompleted: true,
          bestQuizScore: 90,
          quizAttempts: 1,
          mastered: true,
          lastVisitedAt: '2026-01-10T10:00:00.000Z',
        },
      ],
      quizAttempts: [
        {
          source: 'practice_arena',
          sourceId: 'pa-grammar-1',
          skill: 'grammar',
          topic: 'Conditionals',
          totalQuestions: 10,
          correctCount: 5,
          accuracyPercent: 50,
          timeSpentSeconds: 180,
          completedAt: '2026-01-11T10:00:00.000Z',
        },
      ],
      mockAttempts: [],
      errorRecords: [
        {
          questionId: 'q1',
          skill: 'grammar',
          topic: 'Conditionals',
          lessonId: 8,
          questionText: 'If I ___ more time...',
          studentAnswer: 'will have',
          correctAnswer: 'had',
          explanation: 'Second conditional takes past simple.',
          mistakeCount: 3,
          resolved: false,
          lastAttemptAt: '2026-01-11T10:00:00.000Z',
        },
      ],
      writingDrafts: [],
      writingSubmissions: [],
      studyActivity: [],
      diagnosticReport: null,
    });

    assert.equal(report.hasAnyActivity, true);
    assert.equal(report.skillSnapshot.grammarAccuracy, 50);
    assert.ok(report.recommendations.some((r) => r.id === 'rec-weak-grammar' && r.priority === 'high'));
    assert.ok(report.recommendations.some((r) => r.id === 'rec-repeated-errors' && r.priority === 'high'));
    assert.ok(report.recommendations.some((r) => r.id === 'rec-writing-start'));
    assert.ok(report.todaysFocus.length <= 3 && report.todaysFocus.length > 0);
  });

  it('filters Reference Library items and calculates manual writing checklist completion', () => {
    const emailTemplates = filterReferenceItems('Dear', 'email-templates');
    assert.ok(emailTemplates.length >= 1);

    const connectors = filterReferenceItems('despite', 'connectors');
    assert.ok(connectors.length >= 1);

    const p4Items = getChecklistForPart(4);
    assert.ok(p4Items.length >= 5);
    const completion = computeChecklistCompletion(
      { [p4Items[0].id]: true, [p4Items[1].id]: true },
      4
    );
    assert.equal(completion.completed, 2);
    assert.equal(completion.total, p4Items.length);
  });

  it('validates v2 and v3 local backups including optional writingDrafts and savedPhrases', () => {
    const base = {
      app: 'ENGI_PREMIUM',
      schemaVersion: 3,
      exportedAt: '2026-02-01T00:00:00.000Z',
      profile: {
        fullName: 'Sara Ahmed',
        crn: '123456',
        registeredAt: '2026-02-01T00:00:00.000Z',
        dailyTargetMinutes: 45,
        examAttemptWindow: 'March 2026',
      },
      lessonProgress: [],
      quizAttempts: [],
      mockAttempts: [],
      errorRecords: [],
      studentNotes: [],
      bookmarks: [],
      writingSubmissions: [],
      studyActivity: [],
      videoProgress: [],
      writingDrafts: [
        {
          promptId: 'wp4-f1',
          part: 4,
          promptTitle: 'Event Schedule Inquiry',
          register: 'formal',
          draftText: 'Dear Sir or Madam, I am writing to enquire about...',
          wordCount: 10,
          checklistState: { p4_1: true },
          createdAt: '2026-02-01T00:00:00.000Z',
          updatedAt: '2026-02-01T00:00:00.000Z',
        },
      ],
      savedPhrases: [
        {
          phraseId: 'ref-open-formal-1',
          category: 'openings-closings',
          title: 'Formal Opening',
          text: 'I am writing to enquire regarding...',
          savedAt: '2026-02-01T00:00:00.000Z',
        },
      ],
    };

    const res = validateBackupPayload(base);
    assert.equal(res.valid, true);
    assert.equal(res.payload?.writingDrafts?.length, 1);
    assert.equal(res.payload?.savedPhrases?.length, 1);
  });
});
