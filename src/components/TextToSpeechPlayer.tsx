import {
  Headphones,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  X,
} from 'lucide-react';
import type { UseSpeechSynthesisReturn } from '../hooks/useSpeechSynthesis';
import type { ListeningMode } from '../types';
import { ListeningProgress } from './ListeningProgress';
import { PlaybackSpeedSelector } from './PlaybackSpeedSelector';
import { SpeechVoiceSelector } from './SpeechVoiceSelector';

interface Props {
  speech: UseSpeechSynthesisReturn;
  lessonLabel: string;
  onClose?: () => void;
}

const MODES: Array<{ id: ListeningMode; label: string }> = [
  { id: 'full', label: 'Full Lecture' },
  { id: 'section', label: 'Section Learning' },
  { id: 'revision', label: 'Revision Mode' },
];

export function TextToSpeechPlayer({ speech, lessonLabel, onClose }: Props) {
  const isPlaying = speech.status === 'playing';
  const isPaused = speech.status === 'paused';
  const isActive = isPlaying || isPaused;

  return (
    <section
      aria-label="Engi Listen Smart Audio Learning Player"
      className="bg-[#18191C] border border-[#303034] rounded-2xl p-4 sm:p-5 space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#D6B15A]">
            <Headphones className="w-3.5 h-3.5" />
            <span>ENGI LISTEN · Smart Audio Learning</span>
          </div>
          <p className="text-xs text-[#A7A29A]">
            Listen to {lessonLabel} offline using your browser’s built-in voice engine — zero data cost.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-[#A7A29A] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={speech.autoHighlight}
              onChange={(e) => speech.setAutoHighlight(e.target.checked)}
              className="accent-[#D6B15A]"
            />
            <span>Highlight active section</span>
          </label>
          {onClose && (
            <button
              type="button"
              onClick={() => {
                speech.stop();
                onClose();
              }}
              aria-label="Close audio player"
              className="p-1.5 rounded-lg text-[#A7A29A] hover:text-[#F2EBDD] hover:bg-[#202124] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Unsupported or Error Fallback */}
      {(!speech.isSupported || speech.errorMessage) && (
        <div className="rounded-xl bg-[#111214] border border-[#D69B44]/40 p-3.5 text-xs text-[#E8D19A]">
          {speech.errorMessage ||
            'Text-to-speech is currently unavailable in this browser. Please try another supported browser or device.'}
        </div>
      )}

      {/* Mode Switcher + Section Picker */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#111214] border border-[#303034]"
          role="tablist"
          aria-label="Listening mode"
        >
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={speech.mode === m.id}
              disabled={!speech.isSupported}
              onClick={() => speech.setMode(m.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 ${
                speech.mode === m.id
                  ? 'bg-[#D6B15A] text-[#090A0D] font-semibold'
                  : 'text-[#A7A29A] hover:text-[#F2EBDD]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {speech.mode === 'section' && speech.sections.length > 0 && (
          <select
            aria-label="Choose lecture section to listen to"
            value={speech.selectedSectionId}
            onChange={(e) => {
              speech.setSelectedSectionId(e.target.value);
              if (isActive) speech.speakSection(e.target.value);
            }}
            className="bg-[#111214] border border-[#303034] rounded-xl px-3 py-1.5 text-xs text-[#F2EBDD] max-w-xs truncate focus:outline-none focus:border-[#D6B15A]"
          >
            {speech.sections.map((sec) => (
              <option key={sec.id} value={sec.id}>
                {sec.label}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Progress Bar */}
      <ListeningProgress
        currentSectionLabel={speech.currentSectionLabel}
        currentChunkIndex={speech.currentChunkIndex}
        totalChunks={speech.totalChunks}
        progressPercent={speech.progressPercent}
        isActive={isActive}
      />

      {/* Playback Controls + Speed + Voice */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#303034]/80">
        <div className="flex flex-wrap items-center gap-1.5">
          {!isPlaying ? (
            <button
              type="button"
              disabled={!speech.isSupported}
              onClick={() => (isPaused ? speech.resume() : speech.play())}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{isPaused ? 'Resume' : 'Play'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={speech.pause}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D6B15A] text-[#090A0D] font-semibold text-xs hover:bg-[#E8D19A] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Pause className="w-3.5 h-3.5 fill-current" />
              <span>Pause</span>
            </button>
          )}

          <button
            type="button"
            disabled={!isActive}
            onClick={speech.stop}
            aria-label="Stop audio"
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#111214] border border-[#303034] text-xs text-[#F2EBDD] hover:border-[#A98238] disabled:opacity-40 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Stop</span>
          </button>

          <button
            type="button"
            disabled={!speech.isSupported}
            onClick={speech.previousChunk}
            aria-label="Previous audio section"
            title="Previous part"
            className="p-2 rounded-xl bg-[#111214] border border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD] hover:border-[#A98238] disabled:opacity-40 cursor-pointer"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={!speech.isSupported}
            onClick={speech.nextChunk}
            aria-label="Next audio section"
            title="Next part"
            className="p-2 rounded-xl bg-[#111214] border border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD] hover:border-[#A98238] disabled:opacity-40 cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={!speech.isSupported}
            onClick={speech.restart}
            aria-label="Restart lecture audio"
            title="Restart from beginning"
            className="p-2 rounded-xl bg-[#111214] border border-[#303034] text-[#A7A29A] hover:text-[#F2EBDD] hover:border-[#A98238] disabled:opacity-40 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <PlaybackSpeedSelector
            speed={speech.speed}
            onChange={speech.setSpeed}
            disabled={!speech.isSupported}
          />
          <SpeechVoiceSelector
            voices={speech.voices}
            selectedVoiceURI={speech.selectedVoiceURI}
            onChange={speech.setVoiceURI}
            disabled={!speech.isSupported}
          />
        </div>
      </div>
    </section>
  );
}
