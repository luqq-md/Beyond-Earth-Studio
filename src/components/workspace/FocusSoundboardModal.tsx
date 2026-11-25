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
  Timer,
  Volume2,
  Wind,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { ambientAudio, AmbientTrackId } from '../../services/ambientAudio';
import {
  encodeSharedBundle,
  exportFlashcardsToAnkiCsv,
  exportNoteToMarkdown,
} from '../../services/workspaceStorage';
import type { Flashcard, Note } from '../../types/workspace';
import { formatTimerClock } from '../../utils/workspaceHelpers';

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
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          if (phase === 'focus') {
            onPomodoroComplete(preset === '25-5' ? 25 : 50);
            setPhase('break');
            return (preset === '25-5' ? 5 : 10) * 60;
          }
          setPhase('focus');
          return (preset === '25-5' ? 25 : 50) * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, phase, preset, onPomodoroComplete]);

  const switchPreset = (p: '25-5' | '50-10') => {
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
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
              Focus Suite &amp; Soundboard
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pomodoro Timer */}
        <div className="p-4 rounded-xl bg-[#F6F8FB] dark:bg-[#0B1018] border border-[#DCE3EC] dark:border-[#1E2738] text-center space-y-3">
          <div className="flex items-center justify-center gap-2">
            {(['25-5', '50-10'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => switchPreset(p)}
                className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  preset === p
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {p === '25-5' ? '25 / 5 Classic' : '50 / 10 Deep Work'}
              </button>
            ))}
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
              onClick={() => setRunning((r) => !r)}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
            >
              {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{running ? 'Pause' : 'Start Focus'}</span>
            </button>
            <button
              type="button"
              onClick={() => switchPreset(preset)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE3EC] dark:border-[#243044] text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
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

  if (!open || !activeNote) return null;

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyShareBundle = async () => {
    const noteCards = subjectFlashcards.filter((c) => c.noteId === activeNote.id);
    const encoded = encodeSharedBundle(activeNote, noteCards);
    const shareUrl = `${window.location.origin}/workspace#share=${encoded}`;
    await navigator.clipboard.writeText(shareUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2400);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Export and Share"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50"
      onClick={onClose}
    >
      <div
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
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Exporting <span className="font-medium text-slate-800 dark:text-slate-200">{activeNote.title}</span> and{' '}
          <span className="font-mono-tabular">{subjectFlashcards.length}</span> subject flashcards.
        </p>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              setTimeout(() => window.print(), 120);
            }}
            className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] hover:bg-slate-50 dark:hover:bg-[#182030] transition-colors cursor-pointer"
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
                `${activeNote.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`,
                'text/markdown;charset=utf-8',
              )
            }
            className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] hover:bg-slate-50 dark:hover:bg-[#182030] transition-colors cursor-pointer"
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
            onClick={() =>
              downloadFile(
                exportFlashcardsToAnkiCsv(subjectFlashcards),
                'study-flashcards-anki.csv',
                'text/csv;charset=utf-8',
              )
            }
            className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] hover:bg-slate-50 dark:hover:bg-[#182030] transition-colors cursor-pointer"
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

          <button
            type="button"
            onClick={() => void handleCopyShareBundle()}
            className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] hover:bg-slate-50 dark:hover:bg-[#182030] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 text-left">
              {copied ? (
                <Check className="w-4 h-4 text-[#3F9E14] dark:text-[#80FF3B]" />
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

          {onOpenShareImport && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenShareImport();
              }}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] hover:bg-slate-50 dark:hover:bg-[#182030] transition-colors cursor-pointer"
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
      </div>
    </div>
  );
}
