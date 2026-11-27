import { useEffect, useState } from 'react';
import {
  Check,
  CloudRain,
  Coffee,
  Download,
  FileDown,
  Headphones,
  Link2,
  Pause,
  Play,
  Printer,
  RotateCcw,
  Share2,
  Sparkles,
  Timer,
  Vibrate,
  Volume2,
  Wind,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { ambientAudio, AmbientTrackId } from '../../services/ambientAudio';
import {
  STUDY_ATMOSPHERES,
  type StudyAtmosphereId,
} from '../../services/atmosphere';
import { haptics } from '../../services/haptics';
import {
  encodeSharedBundle,
  exportFlashcardsToAnkiCsv,
  exportNoteToMarkdown,
} from '../../services/workspaceStorage';
import type { Flashcard, Note } from '../../types/workspace';
import { copyTextToClipboard, formatTimerClock } from '../../utils/workspaceHelpers';

export interface FocusTimerSnapshot {
  running: boolean;
  secondsLeft: number;
  phase: 'focus' | 'break';
}

interface FocusSoundboardModalProps {
  open: boolean;
  onClose: () => void;
  onPomodoroComplete: (minutes: number) => void;
  onTimerStateChange?: (state: FocusTimerSnapshot) => void;
  atmosphere?: StudyAtmosphereId;
  onChangeAtmosphere?: (id: StudyAtmosphereId) => void;
  hapticsEnabled?: boolean;
  onToggleHaptics?: () => void;
}

const TRACKS: Array<{ id: AmbientTrackId; label: string; icon: typeof CloudRain }> = [
  { id: 'rain', label: 'Alpine Rain', icon: CloudRain },
  { id: 'lofi', label: 'Lo-Fi Chords', icon: Headphones },
  { id: 'coffee', label: 'Coffee Shop', icon: Coffee },
  { id: 'white', label: 'Soft White Noise', icon: Wind },
];

export function FocusSoundboardModal({
  open,
  onClose,
  onPomodoroComplete,
  onTimerStateChange,
  atmosphere = 'alpine',
  onChangeAtmosphere,
  hapticsEnabled = true,
  onToggleHaptics,
}: FocusSoundboardModalProps) {
  const [preset, setPreset] = useState<'25-5' | '50-10'>('25-5');
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [volumes, setVolumes] = useState<Record<AmbientTrackId, number>>({
    rain: 0,
    lofi: 0,
    coffee: 0,
    white: 0,
  });

  useEffect(() => {
    onTimerStateChange?.({ running, secondsLeft, phase });
  }, [running, secondsLeft, phase, onTimerStateChange]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (!running || secondsLeft > 0) return;
    if (phase === 'focus') {
      onPomodoroComplete(preset === '25-5' ? 25 : 50);
      setPhase('break');
      setSecondsLeft((preset === '25-5' ? 5 : 10) * 60);
    } else {
      setPhase('focus');
      setSecondsLeft((preset === '25-5' ? 25 : 50) * 60);
    }
  }, [running, secondsLeft, phase, preset, onPomodoroComplete]);

  const switchPreset = (p: '25-5' | '50-10') => {
    haptics.soft();
    setPreset(p);
    setPhase('focus');
    setRunning(false);
    setSecondsLeft((p === '25-5' ? 25 : 50) * 60);
  };

  const handleVolume = (id: AmbientTrackId, value: number) => {
    setVolumes((prev) => ({ ...prev, [id]: value }));
    ambientAudio.setTrackVolume(id, value / 100);
  };

  if (!open) return null;

  const formattedClock = formatTimerClock(secondsLeft);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Focus Suite and Ambient Soundboard"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-white dark:bg-[#111722] border border-[#DCE3EC] dark:border-[#222C3E] p-5 sm:p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Timer className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B]" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Focus &amp; Study Environment
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              haptics.soft();
              onClose();
            }}
            aria-label="Close focus suite"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pomodoro Timer */}
        <div className="p-4 rounded-xl bg-[#F6F8FB] dark:bg-[#0B1018] border border-[#DCE3EC] dark:border-[#1E2738] text-center space-y-3">
          <div className="inline-flex items-center justify-center gap-1 p-1 rounded-lg bg-white dark:bg-[#131B29] border border-[#E2E8F2] dark:border-[#202B3F]">
            {(['25-5', '50-10'] as const).map((p) => {
              const active = preset === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => switchPreset(p)}
                  className={`relative px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                    active
                      ? 'text-white dark:text-slate-950 font-semibold'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="focus-preset-pill"
                      transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                      className="absolute inset-0 rounded-md bg-slate-900 dark:bg-white shadow-2xs"
                    />
                  )}
                  <span className="relative z-10">
                    {p === '25-5' ? '25 / 5 Classic' : '50 / 10 Deep Work'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="font-mono-tabular text-5xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {formattedClock}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {phase === 'focus' ? 'Focus Interval · +35 XP on completion' : 'Short Recovery Break'}
          </div>

          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                haptics.action();
                setRunning((r) => !r);
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] dark:hover:bg-[#95ff5c] text-white dark:text-zinc-950 text-xs font-semibold active:scale-95 transition-all cursor-pointer"
            >
              {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{running ? 'Pause' : 'Start Focus'}</span>
            </button>
            <button
              type="button"
              onClick={() => switchPreset(preset)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE3EC] dark:border-[#243044] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#161F2E] active:scale-95 transition-all cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Web Audio Ambient Mixer */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Volume2 className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
              <span>Ambient Study Soundboard</span>
            </span>
            <button
              type="button"
              onClick={() => {
                ambientAudio.stopAll();
                setVolumes({ rain: 0, lofi: 0, coffee: 0, white: 0 });
              }}
              className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Mute All
            </button>
          </div>

          <div className="space-y-2.5">
            {TRACKS.map((t) => {
              const Icon = t.icon;
              return (
                <div key={t.id} className="flex items-center gap-3">
                  <Icon className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="text-xs text-slate-700 dark:text-slate-200 w-28 shrink-0">
                    {t.label}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={volumes[t.id]}
                    onChange={(e) => handleVolume(t.id, Number(e.target.value))}
                    aria-label={`${t.label} volume`}
                    className="flex-1 accent-[#3F9E14] dark:accent-[#80FF3B] cursor-pointer"
                  />
                  <span className="font-mono-tabular text-[11px] text-slate-500 w-8 text-right">
                    {volumes[t.id]}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Curated Study Environment Atmosphere Picker */}
        {onChangeAtmosphere && (() => {
          const activeEnv =
            STUDY_ATMOSPHERES.find((item) => item.id === atmosphere) || STUDY_ATMOSPHERES[1];
          const pairTrack = activeEnv.recommendedSound.track;
          const isPairedActive = pairTrack ? volumes[pairTrack] > 0 : Object.values(volumes).every((v) => v === 0);

          const handlePairRecommendedSound = () => {
            haptics.soft();
            ambientAudio.stopAll();
            const nextVolumes: Record<AmbientTrackId, number> = {
              rain: 0,
              lofi: 0,
              coffee: 0,
              white: 0,
            };
            if (pairTrack) {
              nextVolumes[pairTrack] = 35;
              ambientAudio.setTrackVolume(pairTrack, 0.35);
            }
            setVolumes(nextVolumes);
          };

          return (
            <div className="pt-4 border-t border-[#E6ECF4] dark:border-[#1E2738] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <Sparkles className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
                  <span>Study Environment</span>
                </span>
                <button
                  type="button"
                  onClick={handlePairRecommendedSound}
                  className={`inline-flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] rounded px-1.5 py-0.5 ${
                    isPairedActive && pairTrack
                      ? 'text-[#2E7D10] dark:text-[#80FF3B]'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Volume2 className="w-3 h-3 shrink-0" />
                  <span>
                    {pairTrack
                      ? isPairedActive
                        ? `Playing: ${activeEnv.recommendedSound.label}`
                        : `Pair: ${activeEnv.recommendedSound.label}`
                      : 'Quiet Room'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {STUDY_ATMOSPHERES.map((presetItem) => {
                  const active = atmosphere === presetItem.id;
                  return (
                    <button
                      key={presetItem.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        haptics.toggle();
                        onChangeAtmosphere(presetItem.id);
                      }}
                      className={`group text-left p-2 rounded-xl border transition-all duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
                        active
                          ? 'border-[#3F9E14] dark:border-[#80FF3B] bg-[#F2FBF0] dark:bg-[#122416] shadow-xs'
                          : 'border-[#DCE3EC] dark:border-[#222C3E] bg-[#FAFBFD] dark:bg-[#0D131C] hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="relative h-7 w-full rounded-lg overflow-hidden mb-2 border border-black/10 dark:border-white/15">
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 block dark:hidden"
                          style={{ background: presetItem.swatchLight }}
                        />
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 hidden dark:block"
                          style={{ background: presetItem.swatchDark }}
                        />
                        {active && (
                          <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-white/95 dark:bg-zinc-950/90 flex items-center justify-center shadow-2xs">
                            <Check className="w-2.5 h-2.5 text-[#3F9E14] dark:text-[#80FF3B] be-check-pop" />
                          </span>
                        )}
                      </div>
                      <div className="px-0.5">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                          {presetItem.name}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5 line-clamp-1">
                          {presetItem.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Tactile Haptic Feedback Preference */}
        {onToggleHaptics && (
          <div className="pt-3.5 border-t border-[#E6ECF4] dark:border-[#1E2738] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Vibrate className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Subtle Haptic Feedback
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Gentle vibration pulses on supported touch devices
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={hapticsEnabled}
              aria-label="Toggle subtle haptic feedback"
              onClick={onToggleHaptics}
              className={`w-9 h-5 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
                hapticsEnabled ? 'bg-[#3F9E14] dark:bg-[#80FF3B]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white dark:bg-zinc-950 transition-transform ${
                  hapticsEnabled ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}

interface ExportShareModalProps {
  open: boolean;
  onClose: () => void;
  activeNote: Note | null;
  subjectFlashcards: Flashcard[];
  onOpenShareImport?: () => void;
}

export function ExportShareModal({
  open,
  onClose,
  activeNote,
  subjectFlashcards,
  onOpenShareImport,
}: ExportShareModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const displayTitle = activeNote ? activeNote.title.trim() || 'Untitled Note' : 'No Note Selected';
  const safeFileSlug =
    displayTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'study-note';

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyShareBundle = async () => {
    if (!activeNote) return;
    const noteCards = subjectFlashcards.filter((c) => c.noteId === activeNote.id);
    const encoded = encodeSharedBundle(activeNote, noteCards);
    const shareUrl = `${window.location.origin}/workspace#share=${encoded}`;
    await copyTextToClipboard(shareUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2400);
  };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Export and Share"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.14 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 480, damping: 34 }}
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-white dark:bg-[#111722] border border-[#DCE3EC] dark:border-[#222C3E] p-5 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Export &amp; Study Group Share
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white active:scale-90 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          {activeNote ? (
            <>
              Exporting <span className="font-medium text-slate-800 dark:text-slate-200">{displayTitle}</span> and{' '}
              <span className="font-mono-tabular">{subjectFlashcards.length}</span> subject flashcards.
            </>
          ) : (
            'Create or open a note to export PDF, Markdown, or a shareable link—or import a shared link below.'
          )}
        </p>

        <div className="space-y-2">
          {activeNote && (
            <>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setTimeout(() => window.print(), 120);
                }}
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] hover:bg-slate-50 dark:hover:bg-[#182030] active:scale-[0.985] transition-all cursor-pointer"
              >
                <span className="flex items-center gap-3 text-left">
                  <Printer className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B]" />
                  <span>
                    <span className="block text-sm font-medium text-slate-900 dark:text-white">
                      Clean Printable PDF
                    </span>
                    <span className="block text-xs text-slate-500">
                      Formatted print sheet with rendered LaTeX equations
                    </span>
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    exportNoteToMarkdown(activeNote),
                    `${safeFileSlug}.md`,
                    'text/markdown;charset=utf-8',
                  )
                }
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] hover:bg-slate-50 dark:hover:bg-[#182030] active:scale-[0.985] transition-all cursor-pointer"
              >
                <span className="flex items-center gap-3 text-left">
                  <FileDown className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B]" />
                  <span>
                    <span className="block text-sm font-medium text-slate-900 dark:text-white">
                      Markdown (.md)
                    </span>
                    <span className="block text-xs text-slate-500">
                      Preserves headings, tables, code fences, and math
                    </span>
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyShareBundle()}
                className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] hover:bg-slate-50 dark:hover:bg-[#182030] active:scale-[0.985] transition-all cursor-pointer"
              >
                <span className="flex items-center gap-3 text-left">
                  {copied ? (
                    <Check className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B] be-check-pop" />
                  ) : (
                    <Share2 className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B]" />
                  )}
                  <span>
                    <span className="block text-sm font-medium text-slate-900 dark:text-white">
                      {copied ? 'Share Link Copied to Clipboard' : 'Copy Read-Only Study Group Link'}
                    </span>
                    <span className="block text-xs text-slate-500">
                      Self-contained shareable snapshot of this note &amp; cards
                    </span>
                  </span>
                </span>
              </button>
            </>
          )}

          {subjectFlashcards.length > 0 && (
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  exportFlashcardsToAnkiCsv(subjectFlashcards),
                  'study-flashcards-anki.csv',
                  'text/csv;charset=utf-8',
                )
              }
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] hover:bg-slate-50 dark:hover:bg-[#182030] active:scale-[0.985] transition-all cursor-pointer"
            >
              <span className="flex items-center gap-3 text-left">
                <Download className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B]" />
                <span>
                  <span className="block text-sm font-medium text-slate-900 dark:text-white">
                    Anki-Compatible CSV
                  </span>
                  <span className="block text-xs text-slate-500">
                    Front, Back, and Subtopic tags ready for Anki import
                  </span>
                </span>
              </span>
            </button>
          )}

          {onOpenShareImport && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenShareImport();
              }}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] hover:bg-slate-50 dark:hover:bg-[#182030] active:scale-[0.985] transition-all cursor-pointer"
            >
              <span className="flex items-center gap-3 text-left">
                <Link2 className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B]" />
                <span>
                  <span className="block text-sm font-medium text-slate-900 dark:text-white">
                    Open / Import Shared Study Link
                  </span>
                  <span className="block text-xs text-slate-500">
                    Paste a classmate&apos;s study link to preview &amp; import
                  </span>
                </span>
              </span>
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
