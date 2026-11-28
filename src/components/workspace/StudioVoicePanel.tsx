import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Headphones,
  Loader2,
  Pause,
  Play,
  Plus,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { aiClient } from '../../services/aiClient';
import { haptics } from '../../services/haptics';
import { chunkSpeechText } from '../../utils/markdownParser';
import { copyTextToClipboard } from '../../utils/workspaceHelpers';
import type { GroundingScope, Note, NoteBlock } from '../../types/workspace';

interface ScriptTurn {
  speaker: string;
  line: string;
}

interface StudioVoicePanelProps {
  scope: GroundingScope;
  groundedContext: string;
  activeNote: Note | null;
  onInsertBlock: (block: NoteBlock) => void;
  onNotify: (msg: string) => void;
}

export const StudioVoicePanel = memo(function StudioVoicePanel({
  scope,
  groundedContext,
  activeNote,
  onInsertBlock,
  onNotify,
}: StudioVoicePanelProps) {
  const [audioMode, setAudioMode] = useState<'podcast' | 'single'>('podcast');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voiceHint, setVoiceHint] = useState<string | null>(null);
  const [script, setScript] = useState<ScriptTurn[]>([]);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('');
  const [speakingState, setSpeakingState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [speakingSource, setSpeakingSource] = useState<'script' | 'note' | null>(null);
  const [activeLineIdx, setActiveLineIdx] = useState<number>(-1);
  const [copiedScript, setCopiedScript] = useState(false);

  // Monotonic session token prevents stale onend callbacks from cancelled utterances
  const sessionIdRef = useRef(0);
  const queueRef = useRef<Array<{ text: string; speaker: string; lineIdx: number }>>([]);
  const queuePosRef = useRef(0);
  const rateRef = useRef(playbackRate);
  rateRef.current = playbackRate;
  const voicesRef = useRef(voices);
  voicesRef.current = voices;
  const voiceUriRef = useRef(selectedVoiceURI);
  voiceUriRef.current = selectedVoiceURI;

  const speechSupported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  // Load browser voices safely (handles async Chromium voiceschanged event)
  useEffect(() => {
    if (!speechSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices() || [];
      const sorted = [...list].sort((a, b) => {
        const aEn = a.lang.toLowerCase().startsWith('en') ? 0 : 1;
        const bEn = b.lang.toLowerCase().startsWith('en') ? 0 : 1;
        if (aEn !== bEn) return aEn - bEn;
        return a.name.localeCompare(b.name);
      });
      setVoices(sorted);
      if (sorted.length > 0 && !voiceUriRef.current) {
        const preferred =
          sorted.find((v) => /natural|google|samantha|aria|jenny|daniel/i.test(v.name) && v.lang.startsWith('en')) ||
          sorted.find((v) => v.lang.startsWith('en')) ||
          sorted[0];
        if (preferred) setSelectedVoiceURI(preferred.voiceURI);
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [speechSupported]);

  const stopSpeech = useCallback(() => {
    sessionIdRef.current += 1;
    queueRef.current = [];
    queuePosRef.current = 0;
    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speech cancel edge cases
      }
    }
    setSpeakingState('idle');
    setSpeakingSource(null);
    setActiveLineIdx(-1);
  }, [speechSupported]);

  // Reset script & stop playback when active note changes
  useEffect(() => {
    stopSpeech();
    setScript([]);
    setError(null);
    setVoiceHint(null);
  }, [activeNote?.id, stopSpeech]);

  // Stop speech cleanly on unmount
  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      if (speechSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [speechSupported]);

  const pickVoiceForSpeaker = (speaker: string): { voice: SpeechSynthesisVoice | null; pitch: number } => {
    const list = voicesRef.current;
    if (!list.length) return { voice: null, pitch: speaker === 'Sam' ? 1.08 : 0.98 };
    const primary = list.find((v) => v.voiceURI === voiceUriRef.current) || list[0];
    if (speaker !== 'Sam') {
      return { voice: primary, pitch: 1.0 };
    }
    // Give co-host Sam a contrasting English voice if available, otherwise subtle pitch contrast
    const secondary = list.find(
      (v) => v.voiceURI !== primary.voiceURI && v.lang.toLowerCase().startsWith('en'),
    );
    return {
      voice: secondary || primary,
      pitch: secondary ? 1.02 : 1.12,
    };
  };

  const speakNextInQueue = useCallback(
    (sessionId: number) => {
      if (!speechSupported || sessionId !== sessionIdRef.current) return;
      const item = queueRef.current[queuePosRef.current];
      if (!item) {
        setSpeakingState('idle');
        setSpeakingSource(null);
        setActiveLineIdx(-1);
        return;
      }

      setActiveLineIdx(item.lineIdx);
      const utter = new SpeechSynthesisUtterance(item.text);
      const { voice, pitch } = pickVoiceForSpeaker(item.speaker);
      if (voice) utter.voice = voice;
      utter.rate = rateRef.current;
      utter.pitch = pitch;

      utter.onend = () => {
        if (sessionId !== sessionIdRef.current) return;
        queuePosRef.current += 1;
        speakNextInQueue(sessionId);
      };

      utter.onerror = (ev) => {
        if (sessionId !== sessionIdRef.current) return;
        // 'interrupted' / 'canceled' happen normally when user stops or skips
        if (ev.error === 'interrupted' || ev.error === 'canceled') return;
        setSpeakingState('idle');
        setSpeakingSource(null);
        setActiveLineIdx(-1);
        setVoiceHint('Tap Play again or check your device volume / browser voices if audio did not start.');
      };

      window.speechSynthesis.speak(utter);
    },
    [speechSupported],
  );

  const playScriptFromLine = useCallback(
    (turns: ScriptTurn[], startLineIdx = 0) => {
      if (!speechSupported) {
        setVoiceHint('Browser voice playback is not supported here, but you can read or save the script below.');
        return;
      }
      if (!turns.length) return;
      setError(null);
      setVoiceHint(null);
      sessionIdRef.current += 1;
      const mySession = sessionIdRef.current;
      window.speechSynthesis.cancel();

      const expanded: Array<{ text: string; speaker: string; lineIdx: number }> = [];
      for (let i = startLineIdx; i < turns.length; i += 1) {
        const chunks = chunkSpeechText(turns[i].line, 190);
        for (const chunk of chunks) {
          expanded.push({ text: chunk, speaker: turns[i].speaker, lineIdx: i });
        }
      }
      if (!expanded.length) return;

      queueRef.current = expanded;
      queuePosRef.current = 0;
      setSpeakingSource('script');
      setSpeakingState('playing');
      speakNextInQueue(mySession);
    },
    [speechSupported, speakNextInQueue],
  );

  const playActiveNoteAloud = useCallback(() => {
    if (!speechSupported) {
      setVoiceHint('Browser speech synthesis is unavailable in this environment.');
      return;
    }
    if (speakingSource === 'note' && speakingState === 'playing') {
      stopSpeech();
      return;
    }
    const rawText = activeNote
      ? `${activeNote.title}. ${activeNote.blocks.map((b) => b.content).join('. ')}`
      : '';
    const chunks = chunkSpeechText(rawText, 190);
    if (!chunks.length) {
      setError('Select a note with text to read aloud.');
      return;
    }

    setError(null);
    setVoiceHint(null);
    sessionIdRef.current += 1;
    const mySession = sessionIdRef.current;
    window.speechSynthesis.cancel();

    queueRef.current = chunks.map((text) => ({ text, speaker: 'Narrator', lineIdx: -1 }));
    queuePosRef.current = 0;
    setSpeakingSource('note');
    setSpeakingState('playing');
    speakNextInQueue(mySession);
  }, [speechSupported, speakingSource, speakingState, activeNote, stopSpeech, speakNextInQueue]);

  const handleTogglePlayPauseScript = () => {
    if (!script.length) return;
    if (!speechSupported) {
      setError('Browser voice playback is unavailable here.');
      return;
    }
    if (speakingSource === 'script' && speakingState === 'playing') {
      try {
        window.speechSynthesis.pause();
        setSpeakingState('paused');
      } catch {
        stopSpeech();
      }
      return;
    }
    if (speakingSource === 'script' && speakingState === 'paused') {
      try {
        window.speechSynthesis.resume();
        setSpeakingState('playing');
      } catch {
        playScriptFromLine(script, Math.max(0, activeLineIdx));
      }
      return;
    }
    playScriptFromLine(script, 0);
  };

  const handleSpeedChange = (nextRate: number) => {
    setPlaybackRate(nextRate);
    rateRef.current = nextRate;
    // Apply speed immediately if currently playing
    if (speakingState === 'playing') {
      if (speakingSource === 'script' && script.length) {
        playScriptFromLine(script, Math.max(0, activeLineIdx));
      } else if (speakingSource === 'note') {
        const remaining = queueRef.current.slice(queuePosRef.current);
        if (remaining.length) {
          sessionIdRef.current += 1;
          const mySession = sessionIdRef.current;
          window.speechSynthesis.cancel();
          queueRef.current = remaining;
          queuePosRef.current = 0;
          speakNextInQueue(mySession);
        }
      }
    }
  };

  const handleGenerateAudio = async () => {
    if (!groundedContext) {
      setError('Select a note with content first to build a voice revision script.');
      return;
    }
    stopSpeech();
    setBusy(true);
    setError(null);
    setVoiceHint(null);
    try {
      const res = await aiClient.generateAudioOverview({
        context: groundedContext,
        mode: audioMode,
      });
      const turns = Array.isArray(res.script) ? res.script : [];
      setScript(turns);
      onNotify(
        audioMode === 'podcast'
          ? '2-Host study podcast ready — press Play to listen.'
          : 'Narrated study revision ready — press Play to listen.',
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Voice script generation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-3 space-y-3">
      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
        Turn your {scope} into a 2-host study podcast or listen to your active note hands-free.
      </p>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#ECF1F8] dark:bg-[#141C29]">
        <button
          type="button"
          onClick={() => {
            haptics.soft();
            setAudioMode('podcast');
          }}
          className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
            audioMode === 'podcast'
              ? 'bg-white dark:bg-[#1F2B3F] text-slate-950 dark:text-white font-semibold shadow-2xs'
              : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          2-Host Podcast
        </button>
        <button
          type="button"
          onClick={() => {
            haptics.soft();
            setAudioMode('single');
          }}
          className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
            audioMode === 'single'
              ? 'bg-white dark:bg-[#1F2B3F] text-slate-950 dark:text-white font-semibold shadow-2xs'
              : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          Single Narrator
        </button>
      </div>

      {/* Primary Generate + Instant Note Read-Aloud */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleGenerateAudio()}
          className="flex-1 py-2 px-3 rounded-xl bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] dark:hover:bg-[#95ff5c] text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors"
        >
          {busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Headphones className="w-3.5 h-3.5" />
          )}
          <span>
            {busy
              ? 'Writing Script...'
              : audioMode === 'podcast'
                ? 'Create 2-Host Podcast'
                : 'Create Narration'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            haptics.tap();
            playActiveNoteAloud();
          }}
          title="Read your active note aloud right now"
          className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors shrink-0 ${
            speakingSource === 'note' && speakingState === 'playing'
              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white'
              : 'bg-white dark:bg-[#141C29] border-[#DCE3EC] dark:border-[#243044] text-slate-700 dark:text-slate-200 hover:border-[#3F9E14]'
          }`}
        >
          {speakingSource === 'note' && speakingState === 'playing' ? (
            <>
              <Square className="w-3 h-3 fill-current" />
              <span>Stop</span>
            </>
          ) : (
            <>
              <Play className="w-3 h-3 fill-current" />
              <span>Read Note</span>
            </>
          )}
        </button>
      </div>

      {/* Speed & Voice Settings */}
      <div className="rounded-xl p-2.5 bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
            <Volume2 className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
            <span>Speed</span>
          </span>
          <div className="flex items-center gap-1">
            {[0.75, 1, 1.25, 1.5, 2].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => handleSpeedChange(r)}
                className={`px-1.5 py-0.5 rounded text-[11px] font-mono-tabular cursor-pointer transition-colors ${
                  playbackRate === r
                    ? 'bg-slate-900 dark:bg-[#80FF3B] text-white dark:text-zinc-950 font-semibold'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {r}x
              </button>
            ))}
          </div>
        </div>

        {voices.length > 0 && (
          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#EAEFF5] dark:border-[#1E2738]">
            <label
              htmlFor="be-voice-select"
              className="text-[11px] font-medium text-slate-600 dark:text-slate-300 shrink-0"
            >
              Voice
            </label>
            <select
              id="be-voice-select"
              value={selectedVoiceURI}
              onChange={(e) => setSelectedVoiceURI(e.target.value)}
              className="flex-1 min-w-0 max-w-[220px] px-2 py-1 rounded-lg bg-[#F6F8FB] dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#3F9E14] truncate"
            >
              {voices.slice(0, 24).map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {!speechSupported && (
        <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
          <VolumeX className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>Your browser does not expose Speech Synthesis voices, but generated scripts still display below.</span>
        </div>
      )}

      {voiceHint && (
        <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-800 dark:text-amber-200 flex items-start gap-2">
          <Volume2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{voiceHint}</span>
        </div>
      )}

      {error && (
        <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Interactive Script Player + Clickable Lines */}
      {script.length > 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#131A26] border border-[#DCE3EC] dark:border-[#222C3E] overflow-hidden">
          {/* Live Transport Controls */}
          <div className="px-3 py-2.5 bg-[#F7F9FC] dark:bg-[#0F1623] border-b border-[#E5ECF4] dark:border-[#1E2738] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleTogglePlayPauseScript}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer active:scale-95 transition-transform"
              >
                {speakingSource === 'script' && speakingState === 'playing' ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{speakingSource === 'script' && speakingState === 'paused' ? 'Resume' : 'Play'}</span>
                  </>
                )}
              </button>
              {speakingSource === 'script' && speakingState !== 'idle' && (
                <button
                  type="button"
                  onClick={stopSpeech}
                  aria-label="Stop playback"
                  className="p-1.5 rounded-lg border border-[#DCE3EC] dark:border-[#243044] text-slate-600 dark:text-slate-300 hover:text-red-600 cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  const text = script.map((s) => `${s.speaker}: ${s.line}`).join('\n\n');
                  void copyTextToClipboard(text);
                  setCopiedScript(true);
                  window.setTimeout(() => setCopiedScript(false), 1600);
                }}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                {copiedScript ? <Check className="w-3 h-3 text-[#3F9E14]" /> : <Copy className="w-3 h-3" />}
                <span>{copiedScript ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onInsertBlock({
                    id: `audio-script-${Date.now()}`,
                    type: 'callout',
                    calloutTone: 'info',
                    content: script.map((s) => `**${s.speaker}:** ${s.line}`).join('\n'),
                  });
                  onNotify('Voice script saved into your active note.');
                }}
                className="inline-flex items-center gap-1 font-semibold text-[#2E7D10] dark:text-[#80FF3B] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Save</span>
              </button>
            </div>
          </div>

          <div className="p-2.5 space-y-1.5">
            <div className="flex items-center justify-between px-1 text-[10.5px] text-slate-400">
              <span>Click any line to listen from there</span>
              {activeLineIdx >= 0 && speakingSource === 'script' && (
                <span className="font-mono-tabular font-semibold text-[#2E7D10] dark:text-[#80FF3B]">
                  Line {activeLineIdx + 1} / {script.length}
                </span>
              )}
            </div>

            {script.map((seg, idx) => {
              const isActive = speakingSource === 'script' && activeLineIdx === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => playScriptFromLine(script, idx)}
                  className={`w-full text-left p-2 rounded-lg text-xs leading-relaxed transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#EEF8E9] dark:bg-[#14291B] border border-[#A5DB8E] dark:border-[#2C5A37]'
                      : 'border border-transparent hover:bg-[#F5F8FC] dark:hover:bg-[#192334]'
                  }`}
                >
                  <span
                    className={`font-semibold mr-1.5 ${
                      seg.speaker === 'Sam'
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-[#2E7D10] dark:text-[#80FF3B]'
                    }`}
                  >
                    {seg.speaker}:
                  </span>
                  <span className="text-slate-700 dark:text-slate-200">{seg.line}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-[#CBD5E1] dark:border-[#263348] p-5 text-center space-y-1.5">
          <Headphones className="w-6 h-6 mx-auto text-[#3F9E14] dark:text-[#80FF3B]" />
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Hands-Free Voice Revision
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Generate a lively 2-host study podcast (Alex &amp; Sam) from your {scope}, or tap{' '}
            <strong>Read Note</strong> to listen immediately at 0.75x–2x speed.
          </p>
        </div>
      )}
    </div>
  );
});
