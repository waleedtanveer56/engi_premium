import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildLessonSpeechSections,
  cancelGlobalSpeech,
  chunkTextForSpeech,
  filterSupportedVoices,
  flattenSectionsToChunks,
  pickBestVoice,
  type SpeechChunk,
  type SpeechSection,
  type SpeechVoiceOption,
} from '../services/speechService';
import { getAudioPreferences, saveAudioPreferences } from '../storage/preferences';
import type { AudioPreferences, Lesson, ListeningMode } from '../types';

export type SpeechPlaybackStatus = 'idle' | 'playing' | 'paused' | 'unsupported' | 'error';

export interface UseSpeechSynthesisReturn {
  isSupported: boolean;
  status: SpeechPlaybackStatus;
  errorMessage: string | null;
  mode: ListeningMode;
  setMode: (mode: ListeningMode) => void;
  sections: SpeechSection[];
  selectedSectionId: string;
  setSelectedSectionId: (id: string) => void;
  activeSectionId: string | null;
  activeSnippetId: string | null;
  currentChunkIndex: number;
  totalChunks: number;
  progressPercent: number;
  currentSectionLabel: string;
  voices: SpeechVoiceOption[];
  selectedVoiceURI: string;
  speed: number;
  autoHighlight: boolean;
  setSpeed: (speed: number) => void;
  setVoiceURI: (uri: string) => void;
  setAutoHighlight: (enabled: boolean) => void;
  play: (startSectionId?: string) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  restart: () => void;
  previousChunk: () => void;
  nextChunk: () => void;
  speakSection: (sectionId: string) => void;
  speakSnippet: (snippetId: string, text: string, label?: string) => void;
}

export function useSpeechSynthesis(lesson?: Lesson): UseSpeechSynthesisReturn {
  const isSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  const [prefs, setPrefs] = useState<AudioPreferences>(() => getAudioPreferences());
  const [rawVoices, setRawVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [status, setStatus] = useState<SpeechPlaybackStatus>(isSupported ? 'idle' : 'unsupported');
  const [errorMessage, setErrorMessage] = useState<string | null>(
    isSupported
      ? null
      : 'Text-to-speech is currently unavailable in this browser. Please try another supported browser or device.'
  );
  const [selectedSectionId, setSelectedSectionId] = useState<string>('section-intro');
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [activeSnippetId, setActiveSnippetId] = useState<string | null>(null);
  const [currentChunkIndex, setCurrentChunkIndex] = useState<number>(0);
  const [activeChunks, setActiveChunks] = useState<SpeechChunk[]>([]);

  const playbackTokenRef = useRef<number>(0);
  const activeChunksRef = useRef<SpeechChunk[]>([]);
  const currentIndexRef = useRef<number>(0);
  const prefsRef = useRef<AudioPreferences>(prefs);
  const voicesRef = useRef<SpeechSynthesisVoice[]>(rawVoices);

  useEffect(() => {
    prefsRef.current = prefs;
    saveAudioPreferences(prefs);
  }, [prefs]);

  useEffect(() => {
    voicesRef.current = rawVoices;
  }, [rawVoices]);

  // Load voices & listen for async browser voiceschanged
  useEffect(() => {
    if (!isSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices() || [];
      if (list.length > 0) {
        setRawVoices(list);
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [isSupported]);

  const sections = useMemo(() => {
    if (!lesson) return [];
    return buildLessonSpeechSections(lesson, prefs.lastMode);
  }, [lesson, prefs.lastMode]);

  const defaultChunks = useMemo(() => {
    if (!sections.length) return [];
    if (prefs.lastMode === 'section') {
      const target = sections.find((s) => s.id === selectedSectionId) || sections[0];
      return flattenSectionsToChunks(target ? [target] : []);
    }
    return flattenSectionsToChunks(sections);
  }, [sections, prefs.lastMode, selectedSectionId]);

  const voiceOptions = useMemo(() => filterSupportedVoices(rawVoices), [rawVoices]);

  const effectiveVoiceURI = useMemo(() => {
    const picked = pickBestVoice(rawVoices, prefs.voiceURI);
    return picked?.voiceURI || prefs.voiceURI || '';
  }, [rawVoices, prefs.voiceURI]);

  const stop = useCallback(() => {
    playbackTokenRef.current += 1;
    cancelGlobalSpeech();
    setStatus(isSupported ? 'idle' : 'unsupported');
    setActiveSectionId(null);
    setActiveSnippetId(null);
    setCurrentChunkIndex(0);
    currentIndexRef.current = 0;
  }, [isSupported]);

  // Stop speech cleanly whenever lesson changes or component unmounts
  useEffect(() => {
    stop();
    if (sections.length > 0) {
      setSelectedSectionId(sections[0].id);
    }
    return () => {
      playbackTokenRef.current += 1;
      cancelGlobalSpeech();
    };
  }, [lesson?.id]);

  const speakChunkAt = useCallback(
    (chunks: SpeechChunk[], index: number, snippetId: string | null = null) => {
      if (!isSupported) {
        setStatus('unsupported');
        setErrorMessage(
          'Text-to-speech is currently unavailable in this browser. Please try another supported browser or device.'
        );
        return;
      }
      if (!chunks.length || index < 0 || index >= chunks.length) {
        stop();
        return;
      }

      const token = ++playbackTokenRef.current;
      cancelGlobalSpeech();

      activeChunksRef.current = chunks;
      currentIndexRef.current = index;
      setActiveChunks(chunks);
      setCurrentChunkIndex(index);
      setActiveSectionId(chunks[index].sectionId);
      setActiveSnippetId(snippetId);
      setErrorMessage(null);
      setStatus('playing');

      const chunk = chunks[index];
      const utterance = new SpeechSynthesisUtterance(chunk.text);
      const voice = pickBestVoice(voicesRef.current, prefsRef.current.voiceURI);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = 'en-GB';
      }
      utterance.rate = prefsRef.current.speed;
      utterance.pitch = 1.0;

      utterance.onend = () => {
        if (playbackTokenRef.current !== token) return;
        const nextIdx = index + 1;
        if (nextIdx < chunks.length) {
          speakChunkAt(chunks, nextIdx, snippetId);
        } else {
          setStatus('idle');
          setActiveSectionId(null);
          setActiveSnippetId(null);
          setCurrentChunkIndex(0);
          currentIndexRef.current = 0;
        }
      };

      utterance.onerror = (ev) => {
        if (playbackTokenRef.current !== token) return;
        // 'canceled' and 'interrupted' occur naturally during skip/stop/speed changes
        if (ev.error === 'canceled' || ev.error === 'interrupted') return;
        setStatus('error');
        if (ev.error === 'synthesis-unavailable' || ev.error === 'voice-unavailable') {
          setErrorMessage(
            'No speech voices are currently available on this device. Install or enable an English voice in your browser or OS settings to use offline audio.'
          );
        } else if (ev.error === 'not-allowed') {
          setErrorMessage(
            'Your browser blocked audio playback. Click Play directly to start listening.'
          );
        } else {
          setErrorMessage(
            'Audio playback could not continue on this device. Press Play to retry or select a different voice.'
          );
        }
      };

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        setStatus('error');
        setErrorMessage(
          'Text-to-speech could not start on this device. Please try another browser or check device audio settings.'
        );
      }
    },
    [isSupported, stop]
  );

  const play = useCallback(
    (startSectionId?: string) => {
      if (!isSupported) return;
      if (status === 'paused' && !startSectionId) {
        try {
          window.speechSynthesis.resume();
          setStatus('playing');
          return;
        } catch {
          // fall through to re-speak current chunk
        }
      }
      const chunksToPlay = defaultChunks;
      if (!chunksToPlay.length) return;
      let startIdx = 0;
      if (startSectionId) {
        const found = chunksToPlay.findIndex((c) => c.sectionId === startSectionId);
        if (found >= 0) startIdx = found;
      }
      speakChunkAt(chunksToPlay, startIdx, null);
    },
    [defaultChunks, isSupported, speakChunkAt, status]
  );

  const pause = useCallback(() => {
    if (!isSupported || status !== 'playing') return;
    try {
      window.speechSynthesis.pause();
      setStatus('paused');
    } catch {
      stop();
    }
  }, [isSupported, status, stop]);

  const resume = useCallback(() => {
    if (!isSupported || status !== 'paused') return;
    try {
      window.speechSynthesis.resume();
      setStatus('playing');
    } catch {
      if (activeChunksRef.current.length > 0) {
        speakChunkAt(activeChunksRef.current, currentIndexRef.current, activeSnippetId);
      }
    }
  }, [activeSnippetId, isSupported, speakChunkAt, status]);

  const restart = useCallback(() => {
    const targetChunks = activeChunksRef.current.length > 0 ? activeChunksRef.current : defaultChunks;
    if (!targetChunks.length) return;
    speakChunkAt(targetChunks, 0, activeSnippetId);
  }, [activeSnippetId, defaultChunks, speakChunkAt]);

  const previousChunk = useCallback(() => {
    const targetChunks = activeChunksRef.current.length > 0 ? activeChunksRef.current : defaultChunks;
    if (!targetChunks.length) return;
    const prevIdx = Math.max(0, currentIndexRef.current - 1);
    speakChunkAt(targetChunks, prevIdx, activeSnippetId);
  }, [activeSnippetId, defaultChunks, speakChunkAt]);

  const nextChunk = useCallback(() => {
    const targetChunks = activeChunksRef.current.length > 0 ? activeChunksRef.current : defaultChunks;
    if (!targetChunks.length) return;
    const nextIdx = Math.min(targetChunks.length - 1, currentIndexRef.current + 1);
    speakChunkAt(targetChunks, nextIdx, activeSnippetId);
  }, [activeSnippetId, defaultChunks, speakChunkAt]);

  const speakSection = useCallback(
    (sectionId: string) => {
      if (!lesson) return;
      const allSections = buildLessonSpeechSections(lesson, 'full');
      const target = allSections.find((s) => s.id === sectionId);
      if (!target) return;
      const chunks = flattenSectionsToChunks([target]);
      setSelectedSectionId(sectionId);
      speakChunkAt(chunks, 0, null);
    },
    [lesson, speakChunkAt]
  );

  const speakSnippet = useCallback(
    (snippetId: string, text: string, label = 'Practice Audio') => {
      if (activeSnippetId === snippetId && status === 'playing') {
        stop();
        return;
      }
      const parts = chunkTextForSpeech(text, 900);
      if (!parts.length) return;
      const chunks: SpeechChunk[] = parts.map((p, idx) => ({
        id: `${snippetId}-${idx}`,
        sectionId: snippetId,
        sectionLabel: label,
        text: p,
        chunkIndex: idx,
        totalChunks: parts.length,
      }));
      speakChunkAt(chunks, 0, snippetId);
    },
    [activeSnippetId, speakChunkAt, status, stop]
  );

  const setMode = useCallback(
    (mode: ListeningMode) => {
      stop();
      setPrefs((prev) => ({ ...prev, lastMode: mode }));
    },
    [stop]
  );

  const setSpeed = useCallback(
    (speed: number) => {
      setPrefs((prev) => {
        const next = { ...prev, speed };
        prefsRef.current = next;
        return next;
      });
      if (status === 'playing' && activeChunksRef.current.length > 0) {
        speakChunkAt(activeChunksRef.current, currentIndexRef.current, activeSnippetId);
      }
    },
    [activeSnippetId, speakChunkAt, status]
  );

  const setVoiceURI = useCallback(
    (voiceURI: string) => {
      setPrefs((prev) => {
        const next = { ...prev, voiceURI };
        prefsRef.current = next;
        return next;
      });
      if (status === 'playing' && activeChunksRef.current.length > 0) {
        speakChunkAt(activeChunksRef.current, currentIndexRef.current, activeSnippetId);
      }
    },
    [activeSnippetId, speakChunkAt, status]
  );

  const setAutoHighlight = useCallback((autoHighlight: boolean) => {
    setPrefs((prev) => ({ ...prev, autoHighlight }));
  }, []);

  const displayChunks = activeChunks.length > 0 ? activeChunks : defaultChunks;
  const totalChunks = displayChunks.length;
  const currentChunk = displayChunks[currentChunkIndex];
  const progressPercent =
    status === 'idle' || totalChunks === 0
      ? 0
      : Math.min(100, Math.round(((currentChunkIndex + 1) / totalChunks) * 100));

  return {
    isSupported,
    status,
    errorMessage,
    mode: prefs.lastMode,
    setMode,
    sections,
    selectedSectionId,
    setSelectedSectionId,
    activeSectionId,
    activeSnippetId,
    currentChunkIndex,
    totalChunks,
    progressPercent,
    currentSectionLabel: currentChunk?.sectionLabel || sections[0]?.label || 'Ready to listen',
    voices: voiceOptions,
    selectedVoiceURI: effectiveVoiceURI,
    speed: prefs.speed,
    autoHighlight: prefs.autoHighlight,
    setSpeed,
    setVoiceURI,
    setAutoHighlight,
    play,
    pause,
    resume,
    stop,
    restart,
    previousChunk,
    nextChunk,
    speakSection,
    speakSnippet,
  };
}
