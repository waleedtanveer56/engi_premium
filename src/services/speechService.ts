import type { Lesson, ListeningMode } from '../types';

export interface SpeechSection {
  id: string;
  label: string;
  text: string;
}

export interface SpeechChunk {
  id: string;
  sectionId: string;
  sectionLabel: string;
  text: string;
  chunkIndex: number;
  totalChunks: number;
}

export const SPEECH_SPEED_OPTIONS = [0.75, 0.9, 1.0, 1.1, 1.25, 1.5, 1.75] as const;

export function normalizeSpeechText(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/[✓✗→•]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits long educational prose into clean 800–1200 character chunks along paragraph
 * and sentence boundaries so browser Web Speech synthesis never truncates mid-lecture.
 */
export function chunkTextForSpeech(rawText: string, maxChars = 1000): string[] {
  const cleaned = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n+/)
    .map((p) => normalizeSpeechText(p))
    .filter(Boolean);

  if (cleaned.length === 0) return [];

  const chunks: string[] = [];
  let buffer = '';

  const flush = () => {
    const trimmed = buffer.trim();
    if (trimmed) chunks.push(trimmed);
    buffer = '';
  };

  for (const para of cleaned) {
    if (para.length <= maxChars) {
      if (!buffer) {
        buffer = para;
      } else if (buffer.length + 1 + para.length <= maxChars) {
        buffer = `${buffer} ${para}`;
      } else {
        flush();
        buffer = para;
      }
      continue;
    }

    // Split long paragraph by sentence boundaries
    const sentences = para.match(/[^.!?]+(?:[.!?]+|$)/g) || [para];
    for (const rawSentence of sentences) {
      const sentence = rawSentence.trim();
      if (!sentence) continue;
      if (sentence.length > maxChars) {
        flush();
        // Fallback word-level split for extremely long unbroken sentences
        const words = sentence.split(/\s+/);
        let wordBuf = '';
        for (const w of words) {
          if (!wordBuf) {
            wordBuf = w;
          } else if (wordBuf.length + 1 + w.length <= maxChars) {
            wordBuf = `${wordBuf} ${w}`;
          } else {
            chunks.push(wordBuf);
            wordBuf = w;
          }
        }
        if (wordBuf) chunks.push(wordBuf);
      } else if (!buffer) {
        buffer = sentence;
      } else if (buffer.length + 1 + sentence.length <= maxChars) {
        buffer = `${buffer} ${sentence}`;
      } else {
        flush();
        buffer = sentence;
      }
    }
  }

  flush();
  return chunks;
}

/**
 * Extracts strictly educational lecture content for ENGI LISTEN.
 * Deliberately excludes navigation, sidebars, buttons, quiz answer keys, and student notes.
 */
export function buildLessonSpeechSections(lesson: Lesson, mode: ListeningMode): SpeechSection[] {
  if (mode === 'revision') {
    const keyRules: string[] = [];
    const examTraps: string[] = [];
    lesson.concepts.forEach((c) => {
      if (c.formula) keyRules.push(`${c.heading}: ${c.formula}.`);
      if (c.rules && c.rules.length > 0) {
        keyRules.push(`${c.heading}. ${c.rules.slice(0, 3).join('. ')}.`);
      }
      if (c.examTrap) {
        examTraps.push(`Exam trap in ${c.heading}: ${c.examTrap}`);
      }
    });

    const revisionParts = [
      `Quick revision for ${lesson.numberLabel}: ${lesson.title}.`,
      lesson.summaryPoints.length > 0
        ? `Key takeaways. ${lesson.summaryPoints.join('. ')}.`
        : '',
      keyRules.length > 0 ? `Core rules to remember. ${keyRules.join(' ')}` : '',
      examTraps.length > 0 ? `Important exam traps. ${examTraps.join(' ')}` : '',
    ].filter(Boolean);

    return [
      {
        id: 'section-revision',
        label: 'Revision Mode (Summary & Key Rules)',
        text: revisionParts.join('\n'),
      },
    ];
  }

  const sections: SpeechSection[] = [];

  // 1. Introduction & Objectives
  const introText = [
    `${lesson.numberLabel}: ${lesson.title}.`,
    lesson.beginnerIntro,
    lesson.objectives.length > 0
      ? `Learning objectives for this lecture. ${lesson.objectives.join('. ')}.`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  sections.push({
    id: 'section-intro',
    label: 'Introduction & Objectives',
    text: introText,
  });

  // 2. Each Concept Block
  lesson.concepts.forEach((concept, idx) => {
    const parts: string[] = [concept.heading + '.', concept.explanation];
    if (concept.formula) {
      parts.push(`Key structure: ${concept.formula}.`);
    }
    if (concept.rules && concept.rules.length > 0) {
      parts.push(`Key rules. ${concept.rules.join('. ')}.`);
    }
    if (concept.examples && concept.examples.length > 0) {
      const exText = concept.examples
        .map((ex, i) => `Example ${i + 1}: ${ex.sentence}. ${ex.note}`)
        .join(' ');
      parts.push(exText);
    }
    if (concept.examTrap) {
      parts.push(`Exam trap to watch out for: ${concept.examTrap}`);
    }
    sections.push({
      id: `section-concept-${idx}`,
      label: `Concept ${idx + 1}: ${concept.heading}`,
      text: parts.join('\n'),
    });
  });

  // 3. Worked Examples
  if (lesson.workedExamples.length > 0) {
    const workedText = lesson.workedExamples
      .map(
        (we, idx) =>
          `Worked example ${idx + 1}, testing ${we.ruleTested}. Question: ${we.question} The correct answer is ${we.options[we.correctIndex]}. Why? ${we.reason} Recognition tip: ${we.recognitionTip}`
      )
      .join('\n');
    sections.push({
      id: 'section-worked-examples',
      label: 'Worked Exam Examples',
      text: `Worked exam examples.\n${workedText}`,
    });
  }

  // 4. Common Mistakes
  if (lesson.commonMistakes.length > 0) {
    const mistakesText = lesson.commonMistakes
      .map(
        (cm, idx) =>
          `Mistake ${idx + 1}. Avoid saying: ${cm.incorrect}. Instead say: ${cm.correct}. ${cm.why} Tip: ${cm.tip}`
      )
      .join('\n');
    sections.push({
      id: 'section-common-mistakes',
      label: 'Common Mistakes to Avoid',
      text: `Common student mistakes to eliminate.\n${mistakesText}`,
    });
  }

  // 5. Lecture Summary
  if (lesson.summaryPoints.length > 0) {
    sections.push({
      id: 'section-summary',
      label: 'Lecture Summary',
      text: `Lecture summary for ${lesson.numberLabel}.\n${lesson.summaryPoints.join('. ')}.`,
    });
  }

  return sections;
}

export function flattenSectionsToChunks(sections: SpeechSection[], maxChars = 1000): SpeechChunk[] {
  const rawChunks: Array<{ sectionId: string; sectionLabel: string; text: string }> = [];
  for (const section of sections) {
    const parts = chunkTextForSpeech(section.text, maxChars);
    for (const part of parts) {
      rawChunks.push({
        sectionId: section.id,
        sectionLabel: section.label,
        text: part,
      });
    }
  }
  const totalChunks = rawChunks.length;
  return rawChunks.map((c, idx) => ({
    id: `${c.sectionId}-chunk-${idx}`,
    sectionId: c.sectionId,
    sectionLabel: c.sectionLabel,
    text: c.text,
    chunkIndex: idx,
    totalChunks,
  }));
}

export interface SpeechVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  isPreferredUK: boolean;
  isUrdu: boolean;
}

export function filterSupportedVoices(voices: SpeechSynthesisVoice[]): SpeechVoiceOption[] {
  const mapped = voices
    .filter((v) => {
      const lang = (v.lang || '').toLowerCase();
      return lang.startsWith('en') || lang.startsWith('ur');
    })
    .map((v) => {
      const lang = (v.lang || '').toLowerCase();
      return {
        voiceURI: v.voiceURI,
        name: v.name,
        lang: v.lang,
        isPreferredUK: lang === 'en-gb' || lang.startsWith('en-gb') || /uk|british/i.test(v.name),
        isUrdu: lang.startsWith('ur'),
      };
    });

  // Sort: en-GB first, then other en-* voices, then Urdu voices (if actually present on device)
  return mapped.sort((a, b) => {
    if (a.isPreferredUK !== b.isPreferredUK) return a.isPreferredUK ? -1 : 1;
    if (a.isUrdu !== b.isUrdu) return a.isUrdu ? 1 : -1;
    return a.name.localeCompare(b.name);
  });
}

export function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  preferredURI?: string
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  if (preferredURI) {
    const exact = voices.find((v) => v.voiceURI === preferredURI);
    if (exact) return exact;
  }
  const enGB = voices.find((v) => v.lang.toLowerCase().startsWith('en-gb'));
  if (enGB) return enGB;
  const enAny = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
  if (enAny) return enAny;
  return voices[0] || null;
}

export function cancelGlobalSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore synthesis cancel errors on unsupported browsers
    }
  }
}
