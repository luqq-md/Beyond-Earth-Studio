import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Camera, FileText, Loader2, Mic, Square, Upload, X } from 'lucide-react';
import { aiClient } from '../../services/aiClient';
import { markdownToNoteBlocks } from '../../utils/markdownParser';
import { isSubmitShortcut } from '../../utils/workspaceHelpers';
import type { Note, NoteBlock } from '../../types/workspace';

interface CaptureImportModalProps {
  open: boolean;
  initialTab: 'scan' | 'lecture' | 'markdown';
  subjectId: string;
  onClose: () => void;
  onCreateNoteFromCapture: (note: Note) => void;
}

export function CaptureImportModal({
  open,
  initialTab,
  subjectId,
  onClose,
  onCreateNoteFromCapture,
}: CaptureImportModalProps) {
  const [tab, setTab] = useState<'scan' | 'lecture' | 'markdown'>(initialTab);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Scanner state
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string>('');
  const [imageMime, setImageMime] = useState<string>('image/jpeg');

  // Lecture recorder state
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [recordedAudioBase64, setRecordedAudioBase64] = useState<string | null>(null);
  const [recordedMime, setRecordedMime] = useState<string>('audio/webm');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);
  const baseTranscriptRef = useRef<string>('');
  const openRef = useRef(open);
  openRef.current = open;

  // Markdown import state
  const [mdTitle, setMdTitle] = useState('');
  const [mdBody, setMdBody] = useState('');
  const mdFileInputRef = useRef<HTMLInputElement | null>(null);

  const safeStopCaptureStreams = () => {
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore inactive recorder
    } finally {
      mediaRecorderRef.current = null;
    }
    try {
      speechRecRef.current?.stop();
    } catch {
      // ignore inactive speech recognition
    } finally {
      speechRecRef.current = null;
    }
  };

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setError(null);
    } else {
      safeStopCaptureStreams();
      setRecording(false);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!recording) {
      setRecordSeconds(0);
      return;
    }
    const id = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  useEffect(() => {
    return () => {
      safeStopCaptureStreams();
    };
  }, []);

  if (!open) return null;

  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Image is larger than 10 MB. Please choose a smaller photo.');
      return;
    }
    setError(null);
    setImageMime(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setPreviewUrl(dataUrl);
      const commaIdx = dataUrl.indexOf(',');
      setImageBase64(commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '');
    };
    reader.onerror = () => {
      setError('Could not read the selected image file. Please try another photo.');
    };
    reader.readAsDataURL(file);
  };

  const runScanImage = async () => {
    if (!imageBase64) return;
    setBusy(true);
    setError(null);
    try {
      const res = await aiClient.scanNotesImage({
        base64Data: imageBase64,
        mimeType: imageMime,
      });
      const rawBlocks = Array.isArray(res.blocks) ? res.blocks : [];
      const blocks: NoteBlock[] = rawBlocks.map((b, i) => ({
        id: `scan-${Date.now()}-${i}`,
        type: (['heading', 'paragraph', 'checklist', 'callout', 'latex', 'code'].includes(b.type)
          ? b.type
          : 'paragraph') as NoteBlock['type'],
        content: b.content || '',
        calloutTone: b.calloutTone,
      }));
      onCreateNoteFromCapture({
        id: `note-${Date.now()}`,
        subjectId,
        folder: 'Scanned Notes',
        title: res.title || 'Scanned Whiteboard Note',
        tags: res.tags?.length ? res.tags : ['scanned'],
        isFavorite: false,
        blocks: blocks.length ? blocks : [{ id: `b-${Date.now()}`, type: 'paragraph', content: '' }],
        splitSource: null,
        updatedAt: new Date().toISOString(),
      });
      setPreviewUrl(null);
      setImageBase64('');
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Image scanning failed.');
    } finally {
      setBusy(false);
    }
  };

  const startRecording = async () => {
    setError(null);
    setRecordedAudioBase64(null);
    audioChunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;
      setRecordedMime(mr.mimeType || 'audio/webm');

      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (!openRef.current) return;
        const blob = new Blob(audioChunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          if (!openRef.current) return;
          const dataUrl = String(reader.result || '');
          const idx = dataUrl.indexOf(',');
          setRecordedAudioBase64(idx >= 0 ? dataUrl.slice(idx + 1) : null);
        };
        reader.readAsDataURL(blob);
      };
      mr.start();
      setRecording(true);

      // Optional live interim speech preview via Web Speech API if supported
      const SpeechRec =
        (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
          .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
      if (SpeechRec) {
        baseTranscriptRef.current = liveTranscript.trim();
        const rec = new SpeechRec() as {
          continuous: boolean;
          interimResults: boolean;
          lang: string;
          onresult: (ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
          onerror: (ev: { error?: string }) => void;
          start: () => void;
          stop: () => void;
        };
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = 'en-US';
        rec.onresult = (ev) => {
          const spoken = Array.from(ev.results || [])
            .map((r) => r?.[0]?.transcript || '')
            .join(' ')
            .trim();
          const prefix = baseTranscriptRef.current;
          setLiveTranscript(prefix ? `${prefix} ${spoken}` : spoken);
        };
        rec.onerror = (ev) => {
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            setError('Speech preview permission was blocked, but audio is still being recorded for Groq Whisper transcription.');
          }
        };
        try {
          rec.start();
          speechRecRef.current = rec;
        } catch {
          // Audio MediaRecorder still captures cleanly for Whisper
        }
      }
    } catch {
      setError('Microphone permission was denied or unavailable. You can also paste lecture notes below.');
    }
  };

  const stopRecording = () => {
    safeStopCaptureStreams();
    setRecording(false);
  };

  const runTranscribeAndStructure = async () => {
    if (!recordedAudioBase64 && !liveTranscript.trim()) {
      setError('Record audio or paste a lecture transcript first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await aiClient.transcribeLecture({
        base64Audio: recordedAudioBase64 || undefined,
        mimeType: recordedMime,
        rawTranscript: liveTranscript.trim() || undefined,
      });
      const rawBlocks = Array.isArray(res.blocks) ? res.blocks : [];
      const blocks: NoteBlock[] = rawBlocks.map((b, i) => ({
        id: `lec-${Date.now()}-${i}`,
        type: (['heading', 'paragraph', 'checklist', 'callout', 'latex'].includes(b.type)
          ? b.type
          : 'paragraph') as NoteBlock['type'],
        content: b.content || '',
        calloutTone: b.calloutTone,
      }));
      onCreateNoteFromCapture({
        id: `note-${Date.now()}`,
        subjectId,
        folder: 'Recorded Lectures',
        title: res.title || 'Structured Lecture Note',
        tags: ['lecture', 'transcribed'],
        isFavorite: false,
        blocks: blocks.length ? blocks : [{ id: `b-${Date.now()}`, type: 'paragraph', content: liveTranscript.trim() }],
        splitSource: null,
        updatedAt: new Date().toISOString(),
      });
      setLiveTranscript('');
      setRecordedAudioBase64(null);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Lecture structuring failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkdownFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Markdown/text file is larger than 2 MB. Please choose a smaller file.');
      e.target.value = '';
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      setMdBody(content);
      if (!mdTitle.trim()) {
        setMdTitle(file.name.replace(/\.(md|markdown|txt)$/i, '').replace(/[_-]+/g, ' ').trim());
      }
    };
    reader.onerror = () => {
      setError('Could not read the selected file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const importMarkdownNow = () => {
    if (!mdBody.trim()) return;
    const ts = Date.now();
    const parsed = markdownToNoteBlocks(mdBody.replace(/\r\n/g, '\n'), `md-${ts}`);
    const blocks: NoteBlock[] =
      parsed.length > 0
        ? parsed
        : [{ id: `md-${ts}-0`, type: 'paragraph', content: mdBody.trim() }];

    onCreateNoteFromCapture({
      id: `note-${ts}`,
      subjectId,
      folder: 'Imported',
      title: mdTitle.trim() || 'Imported Study Note',
      tags: ['imported'],
      isFavorite: false,
      blocks,
      splitSource: null,
      updatedAt: new Date().toISOString(),
    });
    setMdTitle('');
    setMdBody('');
    onClose();
  };

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Multi-Modal Note Capture"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.14 }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 480, damping: 34 }}
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl bg-white dark:bg-[#111722] border border-[#DCE3EC] dark:border-[#222C3E] p-5 sm:p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Multi-Modal Note Capture
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close capture modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F1F5FA] dark:bg-[#0B1018]">
          {[
            { id: 'scan' as const, label: 'Scan Photo', icon: Camera },
            { id: 'lecture' as const, label: 'Record Lecture', icon: Mic },
            { id: 'markdown' as const, label: 'Paste Markdown', icon: FileText },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  tab === t.id
                    ? 'bg-white dark:bg-[#182233] text-slate-950 dark:text-white font-semibold shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="px-3.5 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {tab === 'scan' && (
          <div className="space-y-4">
            <label className="block border-2 border-dashed border-[#CBD5E1] dark:border-[#263348] rounded-xl p-6 text-center cursor-pointer hover:border-[#3F9E14] transition-colors">
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleImageFile}
                className="hidden"
              />
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Uploaded notebook or whiteboard preview"
                  className="max-h-52 mx-auto rounded-lg object-contain"
                />
              ) : (
                <div className="space-y-2">
                  <Upload className="w-6 h-6 mx-auto text-slate-400" />
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Upload handwritten notes, textbook page, or whiteboard
                  </p>
                  <p className="text-xs text-slate-500">
                    AI extracts clean text, headings, and converts formulas to LaTeX
                  </p>
                </div>
              )}
            </label>

            <button
              type="button"
              disabled={!imageBase64 || busy}
              onClick={() => void runScanImage()}
              className="w-full py-2.5 rounded-xl bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-sm font-semibold disabled:opacity-45 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              <span>{busy ? 'Extracting & Formatting LaTeX...' : 'Convert Photo to Editable Note'}</span>
            </button>
          </div>
        )}

        {tab === 'lecture' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-xl bg-[#F6F8FB] dark:bg-[#0B1018] border border-[#DCE3EC] dark:border-[#1E2738]">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {recording
                    ? `Recording Audio · ${String(Math.floor(recordSeconds / 60)).padStart(2, '0')}:${String(recordSeconds % 60).padStart(2, '0')}`
                    : 'Live Lecture Recorder'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Auto-flags phrases like &ldquo;important for the exam&rdquo; as priority callouts
                </p>
              </div>
              <button
                type="button"
                onClick={recording ? stopRecording : () => void startRecording()}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  recording
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                }`}
              >
                {recording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{recording ? 'Stop' : 'Record'}</span>
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Live Transcript / Pasted Lecture Excerpt
              </label>
              <textarea
                rows={4}
                value={liveTranscript}
                onChange={(e) => setLiveTranscript(e.target.value)}
                placeholder="Live transcription appears here as you speak—or paste raw lecture notes to auto-structure..."
                className="w-full rounded-xl p-3 text-xs bg-[#F8FAFC] dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#3F9E14]"
              />
            </div>

            <button
              type="button"
              disabled={busy || recording || (!recordedAudioBase64 && !liveTranscript.trim())}
              onClick={() => void runTranscribeAndStructure()}
              className="w-full py-2.5 rounded-xl bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-sm font-semibold disabled:opacity-45 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
              <span>{busy ? 'Transcribing & Structuring...' : 'Auto-Structure Lecture Note'}</span>
            </button>
          </div>
        )}

        {tab === 'markdown' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <input
                value={mdTitle}
                onChange={(e) => setMdTitle(e.target.value)}
                placeholder="Note Title"
                className="flex-1 min-w-0 rounded-xl px-3.5 py-2 text-sm bg-[#F8FAFC] dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-slate-900 dark:text-white focus:outline-none focus:border-[#3F9E14]"
              />
              <input
                ref={mdFileInputRef}
                type="file"
                accept=".md,.markdown,.txt,text/markdown,text/plain"
                onChange={handleMarkdownFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => mdFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F8FAFC] dark:bg-[#172030] border border-[#DCE3EC] dark:border-[#263348] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#3F9E14] dark:hover:border-[#80FF3B] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Load .md / .txt</span>
              </button>
            </div>
            <textarea
              rows={6}
              value={mdBody}
              onChange={(e) => setMdBody(e.target.value)}
              onKeyDown={(e) => {
                if (isSubmitShortcut(e) && mdBody.trim()) {
                  e.preventDefault();
                  importMarkdownNow();
                }
              }}
              placeholder="# Heading&#10;Paste Markdown tables, code blocks, - [ ] checklists, or $$LaTeX$$ equations... (Ctrl/Cmd+Enter to import)"
              className="w-full rounded-xl p-3 font-mono text-xs bg-[#F8FAFC] dark:bg-[#0D131D] border border-[#DCE3EC] dark:border-[#243044] text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#3F9E14]"
            />
            <button
              type="button"
              disabled={!mdBody.trim()}
              onClick={importMarkdownNow}
              className="w-full py-2.5 rounded-xl bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-sm font-semibold disabled:opacity-45 cursor-pointer"
            >
              Import as Editable Note
            </button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
