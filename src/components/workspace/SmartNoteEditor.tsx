import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bold,
  Bookmark,
  Camera,
  Check,
  CheckSquare,
  ChevronDown,
  ClipboardCopy,
  Code2,
  Columns2,
  Copy,
  Download,
  Eye,
  FilePlus2,
  FileText,
  FolderInput,
  GripVertical,
  Heading2,
  Info,
  Lightbulb,
  Loader2,
  Mic,
  MoreHorizontal,
  Pencil,
  Plus,
  Printer,
  Redo2,
  Sigma,
  Sparkles,
  Star,
  Table2,
  Trash2,
  Undo2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { NOTE_TEMPLATES, type NoteTemplate } from '../../data/noteTemplates';
import { aiClient } from '../../services/aiClient';
import { haptics } from '../../services/haptics';
import { exportNoteToMarkdown } from '../../services/workspaceStorage';
import {
  addTableColumn,
  computeVerticalScrollTarget,
  copyTextToClipboard,
  cycleListIndex,
  estimateTextareaRows,
  filterSlashCommands,
  removeTableRow,
  sanitizeTagInput,
} from '../../utils/workspaceHelpers';
import { hasBlockMarkdownSyntax, markdownToNoteBlocks } from '../../utils/markdownParser';
import { LatexBlock, RichMathText } from './LatexBlock';
import { MarkdownMathRenderer } from './MarkdownMathRenderer';
import { NotePageTabsBar } from './NotePageTabsBar';
import type { BlockType, Note, NoteBlock, Subject } from '../../types/workspace';

interface SmartNoteEditorProps {
  note: Note | null;
  subjectNotes?: Note[];
  subjects?: Subject[];
  highlightedKeyword: string | null;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onSelectNote?: (noteId: string) => void;
  onCreateNote?: () => void;
  onCreateFromTemplate?: (templateId: NoteTemplate['id']) => void;
  onDuplicateNote?: () => void;
  onDeleteNote?: () => void;
  onMoveNoteToSubject?: (targetSubjectId: string) => void;
  onOpenExport?: () => void;
  onImportFileNote?: (title: string, blocks: NoteBlock[]) => void;
  onUpdateNote: (updated: Note) => void;
  onOpenCaptureModal: (tab: 'scan' | 'lecture') => void;
  onNotify: (msg: string) => void;
}

const TRANSLATE_LANGUAGES = [
  'Spanish',
  'French',
  'Hindi',
  'German',
  'Japanese',
  'Mandarin',
  'Arabic',
  'Portuguese',
] as const;

function parseTextToBlocks(rawText: string): NoteBlock[] {
  const ts = Date.now();
  const parsed = markdownToNoteBlocks(rawText.replace(/\r\n/g, '\n'), `imp-${ts}`);
  return parsed.length > 0
    ? parsed
    : [{ id: `imp-${ts}-0`, type: 'paragraph', content: rawText.trim() || 'Imported note' }];
}

function parseYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1);
    if (u.searchParams.get('v')) return u.searchParams.get('v');
    const embedMatch = u.pathname.match(/\/embed\/([^/?]+)/);
    return embedMatch ? embedMatch[1] : null;
  } catch {
    return null;
  }
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const SLASH_COMMANDS: Array<{
  cmd: string;
  label: string;
  hint: string;
  kind: 'ai' | 'block';
  blockType?: BlockType;
  aiAction?: string;
}> = [
  { cmd: '/summarize', label: 'AI Summarize', hint: 'Insert a concise 3-line summary', kind: 'ai', aiAction: 'summarize' },
  { cmd: '/diagram', label: 'AI Diagram', hint: 'Generate ASCII concept flow diagram', kind: 'ai', aiAction: 'diagram' },
  { cmd: '/mnemonic', label: 'AI Mnemonic', hint: 'Generate catchy acronym or memory hook', kind: 'ai', aiAction: 'mnemonic' },
  { cmd: '/quiz', label: 'AI Quick Quiz', hint: 'Insert an inline self-check question', kind: 'ai', aiAction: 'quiz' },
  { cmd: '/formula', label: 'AI Formula', hint: 'Extract key LaTeX equation', kind: 'ai', aiAction: 'formula' },
  { cmd: '/heading', label: 'Heading', hint: 'Section header block', kind: 'block', blockType: 'heading' },
  { cmd: '/checklist', label: 'Checklist', hint: 'Checkable revision item', kind: 'block', blockType: 'checklist' },
  { cmd: '/callout', label: 'Exam Callout', hint: 'High-priority exam tip box', kind: 'block', blockType: 'callout' },
  { cmd: '/latex', label: 'LaTeX Equation', hint: 'Rendered math expression', kind: 'block', blockType: 'latex' },
  { cmd: '/code', label: 'Code Block', hint: 'Monospace syntax snippet', kind: 'block', blockType: 'code' },
  { cmd: '/table', label: 'Comparison Table', hint: 'Editable structured grid', kind: 'block', blockType: 'table' },
];

function clampFloatingToolbar(rect: DOMRect) {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const estWidth = Math.min(420, vw - 24);
  const left = Math.max(12, Math.min(rect.left, vw - estWidth - 12));
  const preferredTop = rect.top - 52;
  const top = preferredTop >= 56 ? preferredTop : Math.min(vh - 84, rect.bottom + 8);
  return { top: Math.max(52, top), left };
}

export const SmartNoteEditor = memo(function SmartNoteEditor({
  note,
  subjectNotes = [],
  subjects = [],
  highlightedKeyword,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  onSelectNote,
  onCreateNote,
  onCreateFromTemplate,
  onDuplicateNote,
  onDeleteNote,
  onMoveNoteToSubject,
  onOpenExport,
  onImportFileNote,
  onUpdateNote,
  onOpenCaptureModal,
  onNotify,
}: SmartNoteEditorProps) {
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitUrlInput, setSplitUrlInput] = useState('');
  const [ytSeekSeconds, setYtSeekSeconds] = useState(0);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [tagInput, setTagInput] = useState('');
  const [translateLang, setTranslateLang] = useState<string>('Spanish');
  const [fileDropActive, setFileDropActive] = useState(false);

  // Clean click-to-edit formatted math view vs bulk Edit All mode
  const [editAllMode, setEditAllMode] = useState(false);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [pageMenuOpen, setPageMenuOpen] = useState(false);
  const pageMenuRef = useRef<HTMLDivElement | null>(null);

  // Slash command state (keyboard-navigable with Up/Down/Enter/Esc)
  const [slashBlockId, setSlashBlockId] = useState<string | null>(null);
  const [slashFilter, setSlashFilter] = useState('');
  const [slashSelectedIndex, setSlashSelectedIndex] = useState(0);
  const [copiedCodeBlockId, setCopiedCodeBlockId] = useState<string | null>(null);
  const [aiBusyLabel, setAiBusyLabel] = useState<string | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);

  // Block drag-and-drop reordering state
  const [dragBlockId, setDragBlockId] = useState<string | null>(null);
  const [dropTargetBlockId, setDropTargetBlockId] = useState<string | null>(null);

  // Highlight-to-Ask floating toolbar state
  const [selectionState, setSelectionState] = useState<{
    text: string;
    blockId: string;
    top: number;
    left: number;
  } | null>(null);
  const [selectionReply, setSelectionReply] = useState<{
    action: string;
    text: string;
  } | null>(null);

  const editorScrollRef = useRef<HTMLDivElement | null>(null);
  const blockRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const selectionBarRef = useRef<HTMLDivElement | null>(null);
  const sessionBlobUrlsRef = useRef<Set<string>>(new Set());

  // Auto-dismiss floating highlight toolbar on Escape, outside click, or scroll
  useEffect(() => {
    if (!selectionState) return;
    const onOutside = (e: MouseEvent) => {
      if (selectionBarRef.current && !selectionBarRef.current.contains(e.target as Node)) {
        setSelectionState(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectionState(null);
    };
    const onScroll = () => setSelectionState(null);
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [selectionState]);

  // Close Page Options menu on outside click / Escape
  useEffect(() => {
    if (!pageMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (pageMenuRef.current && !pageMenuRef.current.contains(e.target as Node)) {
        setPageMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPageMenuOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [pageMenuOpen]);

  // Revoke all local PDF object URLs cleanly on unmount
  useEffect(() => {
    const urls = sessionBlobUrlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
  }, []);

  // Sync split source inputs when active note changes
  useEffect(() => {
    if (note?.splitSource) {
      setSplitUrlInput(note.splitSource.url);
      if (note.splitSource.kind === 'youtube' && note.splitSource.currentTime) {
        setYtSeekSeconds(note.splitSource.currentTime);
      }
      if (note.splitSource.kind === 'pdf' && note.splitSource.currentPage) {
        setPdfPage(note.splitSource.currentPage);
      }
      if (note.splitSource.kind === 'pdf' && sessionBlobUrlsRef.current.has(note.splitSource.url)) {
        setPdfBlobUrl(note.splitSource.url);
      } else {
        setPdfBlobUrl(null);
      }
    } else {
      setSplitUrlInput('');
      setPdfBlobUrl(null);
    }
    setSelectionState(null);
    setSelectionReply(null);
    setSlashBlockId(null);
    setEditingBlockId(null);
    setPageMenuOpen(false);
    setInlineError(null);
    if (editorScrollRef.current) {
      editorScrollRef.current.scrollTop = 0;
    }
  }, [note?.id]);

  // Scroll to matching block inside the editor canvas only (never leaking scroll to outer window/iframe)
  useEffect(() => {
    if (!highlightedKeyword || !note) return;
    const kw = highlightedKeyword.toLowerCase();
    const match = note.blocks.find((b) => b.content.toLowerCase().includes(kw));
    const container = editorScrollRef.current;
    const targetEl = match ? blockRefs.current[match.id] : null;
    if (container && targetEl) {
      const containerRect = container.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      const targetTop = computeVerticalScrollTarget({
        containerScrollTop: container.scrollTop,
        containerHeight: container.clientHeight,
        itemTopRelativeToContainer: targetRect.top - containerRect.top,
        itemHeight: targetRect.height,
        align: 'center',
      });
      if (targetTop !== null) {
        container.scrollTo({ top: targetTop, behavior: 'smooth' });
      }
    }
  }, [highlightedKeyword, note]);

  const notePlainText = useMemo(() => {
    if (!note) return '';
    return note.blocks.map((b) => b.content).join('\n');
  }, [note]);

  const { wordCount, readMinutes } = useMemo(() => {
    const words = notePlainText.trim() ? notePlainText.trim().split(/\s+/).length : 0;
    return { wordCount: words, readMinutes: Math.max(1, Math.ceil(words / 200)) };
  }, [notePlainText]);

  if (!note) {
    return (
      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-full overflow-clip bg-[var(--be-env-paper)] transition-colors duration-300">
        {onSelectNote && onCreateNote && onCreateFromTemplate && (
          <NotePageTabsBar
            notes={subjectNotes}
            activeNoteId=""
            onSelectNote={onSelectNote}
            onCreateBlankNote={onCreateNote}
            onCreateFromTemplate={onCreateFromTemplate}
          />
        )}
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="max-w-lg w-full text-center space-y-5">
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Start Your Next Study Page
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Create a blank page or pick a ready-made layout for lectures, formulas, labs, or
                exam prep.
              </p>
            </div>
            {onCreateNote && (
              <button
                type="button"
                onClick={onCreateNote}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3F9E14] hover:bg-[#348710] dark:bg-[#80FF3B] dark:hover:bg-[#96ff5d] text-white dark:text-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Create Blank Study Page</span>
              </button>
            )}
            {onCreateFromTemplate && (
              <div className="grid sm:grid-cols-2 gap-2.5 text-left pt-2">
                {NOTE_TEMPLATES.slice(1, 5).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onCreateFromTemplate(tpl.id)}
                    className="rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] bg-[#F8FAFC] dark:bg-[#131A26] hover:border-[#3F9E14] dark:hover:border-[#80FF3B] p-3.5 transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {tpl.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {tpl.description}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const updateBlock = (blockId: string, patch: Partial<NoteBlock>) => {
    onUpdateNote({
      ...note,
      updatedAt: new Date().toISOString(),
      blocks: note.blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)),
    });
  };

  const insertBlockAfter = (afterId: string | null, newBlock: NoteBlock) => {
    const idx = afterId ? note.blocks.findIndex((b) => b.id === afterId) : note.blocks.length - 1;
    const next = [...note.blocks];
    next.splice(idx + 1, 0, newBlock);
    onUpdateNote({ ...note, updatedAt: new Date().toISOString(), blocks: next });
  };

  const deleteBlock = (blockId: string) => {
    if (note.blocks.length <= 1) return;
    onUpdateNote({
      ...note,
      updatedAt: new Date().toISOString(),
      blocks: note.blocks.filter((b) => b.id !== blockId),
    });
  };

  const moveBlockByIndex = (fromIndex: number, toIndex: number) => {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= note.blocks.length ||
      toIndex >= note.blocks.length
    ) {
      return;
    }
    const next = [...note.blocks];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    onUpdateNote({ ...note, updatedAt: new Date().toISOString(), blocks: next });
  };

  const handleBlockKeyReorder = (blockIndex: number, e: React.KeyboardEvent) => {
    if (e.altKey && e.key === 'ArrowUp') {
      e.preventDefault();
      moveBlockByIndex(blockIndex, blockIndex - 1);
    } else if (e.altKey && e.key === 'ArrowDown') {
      e.preventDefault();
      moveBlockByIndex(blockIndex, blockIndex + 1);
    }
  };

  const addBlockOfType = (type: BlockType, afterId: string | null = null) => {
    const id = `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const defaults: Record<BlockType, NoteBlock> = {
      heading: { id, type: 'heading', content: '' },
      paragraph: { id, type: 'paragraph', content: '' },
      checklist: { id, type: 'checklist', content: '', checked: false },
      callout: { id, type: 'callout', calloutTone: 'exam', content: '' },
      latex: { id, type: 'latex', content: '' },
      code: { id, type: 'code', language: 'typescript', content: '' },
      table: {
        id,
        type: 'table',
        content: '',
        rows: [
          ['Column 1', 'Column 2', 'Column 3'],
          ['', '', ''],
        ],
      },
      anchor: {
        id,
        type: 'anchor',
        anchorKind: 'youtube',
        anchorValue: String(ytSeekSeconds),
        anchorLabel: `${formatSeconds(ytSeekSeconds)} — Key lecture moment`,
        content: 'Pinned lecture note',
      },
    };
    insertBlockAfter(afterId, defaults[type]);
    setEditingBlockId(id);
  };

  const executeSlashCommand = async (
    blockId: string,
    cmdItem: (typeof SLASH_COMMANDS)[number],
  ) => {
    setSlashBlockId(null);
    setSlashFilter('');
    setInlineError(null);

    if (cmdItem.kind === 'block' && cmdItem.blockType) {
      if (cmdItem.blockType === 'table') {
        updateBlock(blockId, {
          type: 'table',
          content: 'Comparison Table',
          rows: [
            ['Concept', 'Mechanism', 'Exam Tip'],
            ['', '', ''],
          ],
        });
      } else {
        updateBlock(blockId, {
          type: cmdItem.blockType,
          content: '',
          calloutTone: cmdItem.blockType === 'callout' ? 'exam' : undefined,
          language: cmdItem.blockType === 'code' ? 'typescript' : undefined,
          checked: cmdItem.blockType === 'checklist' ? false : undefined,
        });
      }
      return;
    }

    if (cmdItem.kind === 'ai' && cmdItem.aiAction) {
      setAiBusyLabel(`Running ${cmdItem.cmd}...`);
      try {
        const res = await aiClient.inlineAction({
          action: cmdItem.aiAction,
          selection: '',
          noteContext: `${note.title}\n${notePlainText}`,
        });
        const newType: BlockType =
          cmdItem.aiAction === 'formula'
            ? 'latex'
            : cmdItem.aiAction === 'diagram'
              ? 'code'
              : 'callout';
        updateBlock(blockId, {
          type: newType,
          calloutTone: newType === 'callout' ? 'tip' : undefined,
          language: newType === 'code' ? 'text' : undefined,
          content: res.result.replace(/^\$\$|\$\$$/g, '').trim(),
        });
        onNotify(`${cmdItem.label} inserted into note.`);
      } catch (err: unknown) {
        setInlineError(err instanceof Error ? err.message : 'Slash command failed.');
      } finally {
        setAiBusyLabel(null);
      }
    }
  };

  const handleTextSelect = (blockId: string, e: React.SyntheticEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    const el = e.currentTarget;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const selected = el.value.slice(start, end).trim();
    if (selected.length >= 6) {
      const rect = el.getBoundingClientRect();
      const pos = clampFloatingToolbar(rect);
      setSelectionState({
        text: selected,
        blockId,
        top: pos.top,
        left: pos.left,
      });
    } else {
      setSelectionState(null);
    }
  };

  const runHighlightAction = async (
    action: 'explain-simply' | 'real-world-example' | 'translate' | 'fix-grammar' | 'quiz',
  ) => {
    if (!selectionState) return;
    setInlineError(null);
    setAiBusyLabel(action === 'quiz' ? 'AI: Quick Check...' : `AI: ${action.replace('-', ' ')}...`);
    try {
      const res = await aiClient.inlineAction({
        action,
        selection: selectionState.text,
        noteContext: `${note.title}\n${notePlainText}`,
        targetLanguage: translateLang,
      });
      if (action === 'fix-grammar' && res.result) {
        const block = note.blocks.find((b) => b.id === selectionState.blockId);
        if (block) {
          updateBlock(block.id, {
            content: block.content.replace(selectionState.text, res.result),
          });
          onNotify('Grammar refined inline.');
        }
        setSelectionState(null);
      } else {
        setSelectionReply({
          action:
            action === 'translate'
              ? `Translated (${translateLang})`
              : action === 'quiz'
                ? 'Quick Self-Check'
                : action,
          text: res.result,
        });
      }
    } catch (err: unknown) {
      setInlineError(err instanceof Error ? err.message : 'Highlight action failed.');
    } finally {
      setAiBusyLabel(null);
    }
  };

  const attachYouTubeUrl = () => {
    const trimmed = splitUrlInput.trim();
    if (!trimmed) return;
    const ytId = parseYouTubeId(trimmed);
    if (!ytId) {
      setInlineError(
        'Please paste a valid YouTube lecture link (e.g. https://youtube.com/watch?v=... or https://youtu.be/...).',
      );
      return;
    }
    setInlineError(null);
    onUpdateNote({
      ...note,
      splitSource: {
        kind: 'youtube',
        url: trimmed,
        title: 'YouTube Lecture',
        currentTime: ytSeekSeconds,
      },
    });
    setSplitOpen(true);
  };

  const attachPdfFile = (file: File) => {
    const url = URL.createObjectURL(file);
    sessionBlobUrlsRef.current.add(url);
    setPdfBlobUrl(url);
    setPdfPage(1);
    setInlineError(null);
    onUpdateNote({
      ...note,
      splitSource: {
        kind: 'pdf',
        url,
        title: file.name,
        currentPage: 1,
      },
    });
    setSplitOpen(true);
    onNotify(`Attached PDF "${file.name}" in split-screen view.`);
  };

  const handlePdfUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    attachPdfFile(file);
    e.target.value = '';
  };

  const handleFileDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    if (dragBlockId) return;
    if (!e.dataTransfer.files || e.dataTransfer.files.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    setFileDropActive(false);

    const file = e.dataTransfer.files[0];
    const lowerName = file.name.toLowerCase();

    if (file.type === 'application/pdf' || lowerName.endsWith('.pdf')) {
      attachPdfFile(file);
      return;
    }

    if (
      file.type.startsWith('text/') ||
      lowerName.endsWith('.md') ||
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.markdown')
    ) {
      try {
        const text = await file.text();
        const parsedBlocks = parseTextToBlocks(text);
        const cleanTitle = file.name.replace(/\.(md|markdown|txt)$/i, '').trim() || 'Imported Note';
        if (onImportFileNote) {
          onImportFileNote(cleanTitle, parsedBlocks);
          onNotify(`Imported "${cleanTitle}" (${parsedBlocks.length} blocks).`);
        } else {
          onUpdateNote({
            ...note,
            updatedAt: new Date().toISOString(),
            blocks: [...note.blocks, ...parsedBlocks],
          });
          onNotify(`Appended "${file.name}" into your active note.`);
        }
      } catch {
        setInlineError(`Could not read "${file.name}". Please try a UTF-8 .md or .txt file.`);
      }
      return;
    }

    if (file.type.startsWith('image/')) {
      setInlineError(null);
      setAiBusyLabel(`Scanning "${file.name}" into structured notes...`);
      try {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read image file.'));
          reader.readAsDataURL(file);
        });
        const commaIdx = dataUrl.indexOf(',');
        const base64Image = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        const scanned = await aiClient.scanNotesImage({
          base64Data: base64Image,
          mimeType: file.type || 'image/png',
        });
        const ts = Date.now();
        const blocks: NoteBlock[] = (scanned.blocks || []).map((b, i) => ({
          id: `scan-${ts}-${i}`,
          type: b.type,
          content: b.content,
          calloutTone: b.type === 'callout' ? 'info' : undefined,
        }));
        if (onImportFileNote) {
          onImportFileNote(scanned.title || file.name, blocks);
          onNotify(`Scanned photo "${file.name}" into a new note!`);
        } else {
          onUpdateNote({
            ...note,
            updatedAt: new Date().toISOString(),
            blocks: [...note.blocks, ...blocks],
          });
          onNotify(`Inserted scanned photo notes from "${file.name}".`);
        }
      } catch (err: unknown) {
        setInlineError(err instanceof Error ? err.message : 'Photo scan failed.');
      } finally {
        setAiBusyLabel(null);
      }
      return;
    }

    setInlineError('Unsupported file type. Drop a .md, .txt, .pdf, or image file.');
  };

  const pinCurrentAnchor = () => {
    const src = note.splitSource;
    if (!src) return;
    const id = `anc-${Date.now()}`;
    if (src.kind === 'youtube') {
      insertBlockAfter(null, {
        id,
        type: 'anchor',
        anchorKind: 'youtube',
        anchorValue: String(ytSeekSeconds),
        anchorLabel: `${formatSeconds(ytSeekSeconds)} — Synced lecture timestamp`,
        content: `Jump to ${formatSeconds(ytSeekSeconds)}`,
      });
    } else {
      insertBlockAfter(null, {
        id,
        type: 'anchor',
        anchorKind: 'pdf',
        anchorValue: String(pdfPage),
        anchorLabel: `Page ${pdfPage} — ${src.title}`,
        content: `Jump to Page ${pdfPage}`,
      });
    }
    onNotify('Pinned clickable reference anchor to note.');
  };

  const jumpToAnchor = (block: NoteBlock) => {
    setSplitOpen(true);
    if (block.anchorKind === 'youtube') {
      const sec = Number(block.anchorValue) || 0;
      setYtSeekSeconds(sec);
      onNotify(`Jumped lecture player to ${formatSeconds(sec)}.`);
    } else if (block.anchorKind === 'pdf') {
      const pg = Number(block.anchorValue) || 1;
      setPdfPage(pg);
      onNotify(`Jumped PDF viewer to Page ${pg}.`);
    }
  };

  const filteredSlash = filterSlashCommands(SLASH_COMMANDS, slashFilter);

  const activeYtId = note.splitSource?.kind === 'youtube' ? parseYouTubeId(note.splitSource.url) : null;
  const activePdfUrl =
    note.splitSource?.kind === 'pdf'
      ? pdfBlobUrl ||
        (!note.splitSource.url.startsWith('blob:') ||
        sessionBlobUrlsRef.current.has(note.splitSource.url)
          ? note.splitSource.url
          : null)
      : null;
  const isExpiredLocalPdf =
    note.splitSource?.kind === 'pdf' &&
    note.splitSource.url.startsWith('blob:') &&
    !activePdfUrl;

  return (
    <div
      onDragOver={(e) => {
        if (dragBlockId) return;
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setFileDropActive(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setFileDropActive(false);
      }}
      onDrop={(e) => void handleFileDrop(e)}
      className="relative flex-1 flex flex-col min-w-0 min-h-0 h-full overflow-clip bg-[var(--be-env-paper)]"
    >
      {/* Drag-and-Drop File Import Overlay */}
      {fileDropActive && (
        <div
          onDragLeave={() => setFileDropActive(false)}
          className="no-print absolute inset-3 z-40 rounded-2xl border-2 border-dashed border-[#3F9E14] dark:border-[#80FF3B] bg-[#F4FBF0]/95 dark:bg-[#0E1A14]/95 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-center p-6 pointer-events-none"
        >
          <Upload className="w-8 h-8 text-[#3F9E14] dark:text-[#80FF3B]" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Drop to Import Into Beyond Earth Study
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-sm">
            Supports <strong>.md / .txt</strong> notes, <strong>.pdf</strong> textbooks (opens in
            split-screen), and <strong>photos</strong> of handwriting or slides (AI scan).
          </p>
        </div>
      )}

      {/* Official-App Subject Page Tabs + New Page + Student Templates */}
      {onSelectNote && onCreateNote && onCreateFromTemplate && (
        <NotePageTabsBar
          notes={subjectNotes.length > 0 ? subjectNotes : [note]}
          activeNoteId={note.id}
          onSelectNote={onSelectNote}
          onCreateBlankNote={onCreateNote}
          onCreateFromTemplate={onCreateFromTemplate}
        />
      )}

      {/* Crisp Responsive Editor Action Bar (Zero clipping at 390px mobile or widened AI chatbar) */}
      <div className="no-print shrink-0 px-2.5 sm:px-4 py-1 border-b border-[#DCE3EC] dark:border-[#1E2738] flex flex-wrap items-center justify-between gap-x-2 gap-y-1 bg-[var(--be-env-chrome)]">
        <div className="flex-1 min-w-[140px] flex items-center gap-1.5 overflow-hidden">
          <button
            type="button"
            onClick={() => {
              haptics.soft();
              onUpdateNote({ ...note, isFavorite: !note.isFavorite });
            }}
            title={note.isFavorite ? 'Remove from favorites' : 'Pin page to favorites'}
            aria-label={note.isFavorite ? 'Remove page from favorites' : 'Pin page to favorites'}
            className={`inline-flex items-center justify-center w-8 h-8 sm:w-7 sm:h-7 rounded-lg border border-transparent hover:bg-slate-100 dark:hover:bg-[#182233] active:scale-90 transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
              note.isFavorite ? 'text-amber-500' : 'text-slate-400'
            }`}
          >
            <Star
              key={note.isFavorite ? 'fav-on' : 'fav-off'}
              className={`w-3.5 h-3.5 ${note.isFavorite ? 'be-check-pop' : ''}`}
              fill={note.isFavorite ? 'currentColor' : 'none'}
            />
          </button>
          <div className="relative inline-flex items-center max-w-[130px] sm:max-w-[175px] min-w-0">
            <span
              aria-hidden="true"
              className="invisible inline-block px-1.5 py-0.5 text-xs font-medium whitespace-pre truncate"
            >
              {note.folder || 'Folder'}
            </span>
            <input
              value={note.folder}
              size={1}
              placeholder="Folder"
              onChange={(e) =>
                onUpdateNote({ ...note, folder: e.target.value, updatedAt: new Date().toISOString() })
              }
              aria-label="Note folder name"
              title="Click to rename folder"
              className="absolute inset-0 w-full h-full min-w-0 px-1.5 py-0.5 rounded bg-transparent hover:bg-slate-100 dark:hover:bg-[#182233] focus:bg-white dark:focus:bg-[#0D131D] focus:outline-none focus:ring-1 focus:ring-[#3F9E14] text-xs font-medium text-slate-600 dark:text-slate-300 truncate"
            />
          </div>
          <span className="hidden md:inline text-slate-300 dark:text-slate-700 shrink-0" aria-hidden="true">·</span>
          <span className="hidden md:inline font-mono-tabular text-[11px] text-slate-400 whitespace-nowrap truncate">
            {wordCount} words · {readMinutes} min
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onUndo && onRedo && (
            <div className="inline-flex items-center rounded-lg border border-[#DCE3EC] dark:border-[#243044] bg-white dark:bg-[#161F2E] overflow-hidden shrink-0">
              <button
                type="button"
                disabled={!canUndo}
                onClick={() => {
                  haptics.soft();
                  onUndo();
                }}
                title="Undo (⌘Z / Ctrl+Z)"
                aria-label="Undo last note edit"
                className="inline-flex items-center justify-center w-8 h-8 sm:w-7 sm:h-7 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1D283A] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3F9E14]"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={() => {
                  haptics.soft();
                  onRedo();
                }}
                title="Redo (⌘⇧Z / Ctrl+Shift+Z)"
                aria-label="Redo note edit"
                className="inline-flex items-center justify-center w-8 h-8 sm:w-7 sm:h-7 border-l border-[#DCE3EC] dark:border-[#243044] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1D283A] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3F9E14]"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Formatted Read/Click-to-Edit vs Edit All Mode Toggle */}
          <button
            type="button"
            onClick={() => {
              haptics.toggle();
              setEditAllMode((v) => !v);
              setEditingBlockId(null);
            }}
            title={
              editAllMode
                ? 'Switch back to clean formatted math view (click any block to edit)'
                : 'Open all blocks as raw text editors at once'
            }
            aria-label={editAllMode ? 'Switch to formatted view' : 'Edit all blocks'}
            className={`inline-flex items-center justify-center gap-1.5 h-8 sm:h-7 px-2 sm:px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
              editAllMode
                ? 'bg-[#EEF6EA] dark:bg-[#142516] text-[#2E7D10] dark:text-[#80FF3B] border-[#C6E4B7] dark:border-[#244329]'
                : 'bg-white dark:bg-[#161F2E] text-slate-700 dark:text-slate-200 border-[#DCE3EC] dark:border-[#243044] hover:bg-slate-50 dark:hover:bg-[#1D283A]'
            }`}
          >
            {editAllMode ? (
              <>
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Formatted</span>
              </>
            ) : (
              <>
                <Pencil className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Edit All</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              haptics.toggle();
              setSplitOpen((v) => !v);
            }}
            title="Study alongside a PDF textbook or YouTube lecture"
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
              splitOpen
                ? 'bg-slate-900 dark:bg-[#80FF3B] text-white dark:text-zinc-950 border-slate-900 dark:border-[#80FF3B]'
                : 'bg-white dark:bg-[#161F2E] text-slate-700 dark:text-slate-200 border-[#DCE3EC] dark:border-[#243044] hover:bg-slate-50 dark:hover:bg-[#1D283A]'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5 shrink-0" />
            <span>{splitOpen ? 'Close Split' : 'Split View'}</span>
          </button>

        {/* Crystal-Clear Plain-English Page Options Menu (Pinned outside scroll container so dropdown never clips) */}
        <div className="relative shrink-0" ref={pageMenuRef}>
          <button
            type="button"
            onClick={() => setPageMenuOpen((v) => !v)}
            aria-expanded={pageMenuOpen}
            title="Page actions: scan notes, split view, duplicate, move, print, or delete"
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#161F2E] border border-[#DCE3EC] dark:border-[#243044] hover:border-[#3F9E14]/60 dark:hover:border-[#80FF3B]/50 hover:bg-slate-50 dark:hover:bg-[#1D283A] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
            <span>Page</span>
            <ChevronDown
              className={`w-3 h-3 text-slate-400 transition-transform duration-150 ${
                pageMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <AnimatePresence>
            {pageMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                className="absolute right-0 top-full mt-1.5 w-60 max-w-[calc(100vw-1rem)] max-h-[min(70dvh,420px)] overflow-y-auto overscroll-contain rounded-xl border border-[#DCE3EC] dark:border-[#243044] bg-white dark:bg-[#111827] shadow-2xl py-1.5 z-50 text-xs origin-top-right"
              >
                {onCreateNote && (
                  <button
                    type="button"
                    onClick={() => {
                      onCreateNote();
                      setPageMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
                    <span>New Blank Page</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSplitOpen((v) => !v);
                    setPageMenuOpen(false);
                  }}
                  className="sm:hidden w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
                >
                  <Columns2 className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
                  <span>{splitOpen ? 'Close Split PDF / Video' : 'Split PDF / Video'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onOpenCaptureModal('scan');
                    setPageMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
                  <span>Scan Photo / Handwritten Notes</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onOpenCaptureModal('lecture');
                    setPageMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B]" />
                  <span>Record Lecture Audio</span>
                </button>

                <div className="my-1 border-t border-[#EEF2F6] dark:border-[#1E293B]" />

                <button
                  type="button"
                  onClick={() => {
                    const md = exportNoteToMarkdown(note);
                    void copyTextToClipboard(md);
                    onNotify('Copied full note text to your clipboard.');
                    setPageMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
                >
                  <ClipboardCopy className="w-3.5 h-3.5 text-slate-500" />
                  <span>Copy Note Text</span>
                </button>

                {onDuplicateNote && (
                  <button
                    type="button"
                    onClick={() => {
                      onDuplicateNote();
                      setPageMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                    <span>Duplicate This Page</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setPageMenuOpen(false);
                    window.print();
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-500" />
                  <span>Print / Save as PDF</span>
                </button>

                {onOpenExport && (
                  <button
                    type="button"
                    onClick={() => {
                      setPageMenuOpen(false);
                      onOpenExport();
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#182233] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-500" />
                    <span>Export / Share Study Link</span>
                  </button>
                )}

                {subjects.length > 1 && onMoveNoteToSubject && (
                  <div className="my-1.5 pt-1.5 border-t border-[#EEF2F6] dark:border-[#1E293B]">
                    <div className="px-3.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <FolderInput className="w-3 h-3" />
                      <span>Move Page to Subject</span>
                    </div>
                    {subjects.map((subj) => {
                      const isCurrent = subj.id === note.subjectId;
                      return (
                        <button
                          key={subj.id}
                          type="button"
                          disabled={isCurrent}
                          onClick={() => {
                            onMoveNoteToSubject(subj.id);
                            setPageMenuOpen(false);
                          }}
                          className="w-full flex items-center justify-between gap-2 px-3.5 py-1.5 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#182233] disabled:opacity-50 cursor-pointer disabled:cursor-default"
                        >
                          <span className="truncate">{subj.name}</span>
                          {isCurrent && (
                            <Check className="w-3 h-3 text-[#3F9E14] dark:text-[#80FF3B] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {onDeleteNote && (
                  <div className="mt-1 pt-1 border-t border-[#EEF2F6] dark:border-[#1E293B]">
                    <button
                      type="button"
                      onClick={() => {
                        setPageMenuOpen(false);
                        onDeleteNote();
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Move Page to Trash</span>
                    </button>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Main Split or Single Canvas (Stacks cleanly on mobile portrait, side-by-side on md+) */}
      <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-clip">
        {/* LEFT/TOP SPLIT PANE: YouTube Lecture or PDF Textbook Annotator */}
        <AnimatePresence initial={false}>
          {splitOpen && (
            <motion.div
              key="split-annotator-pane"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="no-print w-full h-[38dvh] min-h-[185px] border-b md:w-1/2 md:h-auto md:min-w-[280px] md:border-b-0 md:border-r border-[#DCE3EC] dark:border-[#1E2738] flex flex-col bg-[#F6F8FB] dark:bg-[#0A0F17] shrink-0"
            >
            <div className="p-3 border-b border-[#DCE3EC] dark:border-[#1E2738] space-y-2">
              <div className="flex items-center gap-1.5">
                <input
                  value={splitUrlInput}
                  onChange={(e) => setSplitUrlInput(e.target.value)}
                  placeholder="Paste YouTube lecture URL..."
                  className="flex-1 px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#131B28] border border-[#DCE3EC] dark:border-[#243044] text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#3F9E14]"
                />
                <button
                  type="button"
                  onClick={attachYouTubeUrl}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-medium cursor-pointer shrink-0"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Load</span>
                </button>
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#131B28] border border-[#DCE3EC] dark:border-[#243044] text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept="application/pdf"
                  onChange={handlePdfUpload}
                  className="hidden"
                />
              </div>

              {note.splitSource && (
                <div className="flex items-center justify-between gap-2 text-xs">
                  {note.splitSource.kind === 'youtube' ? (
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500">Timestamp (sec):</span>
                      <input
                        type="number"
                        min={0}
                        value={ytSeekSeconds}
                        onChange={(e) => setYtSeekSeconds(Math.max(0, Number(e.target.value)))}
                        className="w-20 px-2 py-1 rounded bg-white dark:bg-[#131B28] border border-[#DCE3EC] dark:border-[#243044] font-mono-tabular text-xs"
                      />
                      <span className="font-mono-tabular text-slate-500">
                        ({formatSeconds(ytSeekSeconds)})
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500">Page:</span>
                      <input
                        type="number"
                        min={1}
                        value={pdfPage}
                        onChange={(e) => setPdfPage(Math.max(1, Number(e.target.value)))}
                        className="w-16 px-2 py-1 rounded bg-white dark:bg-[#131B28] border border-[#DCE3EC] dark:border-[#243044] font-mono-tabular text-xs"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={pinCurrentAnchor}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Bookmark className="w-3 h-3" />
                    <span>
                      Pin {note.splitSource.kind === 'youtube' ? formatSeconds(ytSeekSeconds) : `p. ${pdfPage}`}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 min-h-0 p-3 flex flex-col">
              {note.splitSource?.kind === 'youtube' && activeYtId ? (
                <iframe
                  key={`${activeYtId}-${ytSeekSeconds}`}
                  src={`https://www.youtube.com/embed/${activeYtId}?start=${ytSeekSeconds}&rel=0`}
                  title="Split-Screen YouTube Lecture"
                  className="w-full h-full rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] bg-black"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : activePdfUrl ? (
                <iframe
                  key={`${activePdfUrl}-${pdfPage}`}
                  src={`${activePdfUrl}#page=${pdfPage}`}
                  title="Split-Screen PDF Textbook"
                  className="w-full h-full rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] bg-white"
                />
              ) : isExpiredLocalPdf ? (
                <div className="flex-1 rounded-xl border border-dashed border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 flex flex-col items-center justify-center p-6 text-center space-y-3">
                  <FileText className="w-7 h-7 text-amber-600 dark:text-amber-400" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Local PDF Expired After Page Refresh
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 max-w-xs leading-relaxed">
                    Browsers clear temporary local PDF links when you refresh. Re-attach{' '}
                    <strong>{note.splitSource?.title || 'your PDF'}</strong> to resume at Page{' '}
                    {pdfPage}.
                  </p>
                  <button
                    type="button"
                    onClick={() => pdfInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#3F9E14] dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Re-attach PDF</span>
                  </button>
                </div>
              ) : (
                <div className="flex-1 rounded-xl border border-dashed border-[#CBD5E1] dark:border-[#263348] flex flex-col items-center justify-center p-6 text-center space-y-2">
                  <Columns2 className="w-7 h-7 text-slate-400" />
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Side-by-Side Lecture &amp; Textbook Annotator
                  </p>
                  <p className="text-xs text-slate-500 max-w-xs">
                    Paste any YouTube lecture URL above or upload a local PDF textbook to take
                    synced notes with clickable timestamp and page-jump pins.
                  </p>
                </div>
              )}
            </div>
          </motion.div>
          )}
        </AnimatePresence>

        {/* RIGHT / PRIMARY CANVAS: Compact High-Density Rich Block + LaTeX Editor */}
        <div
          ref={editorScrollRef}
          className="print-only-expand flex-1 min-w-0 min-h-0 overflow-y-auto overscroll-contain px-3.5 sm:px-8 py-4 sm:py-6 pb-24 sm:pb-28"
        >
          <div className="max-w-3xl mx-auto space-y-4">
            {/* Note Title & Inline Tags (Light disappearing placeholders when blank) */}
            <div className="space-y-2 border-b border-[#E7EDF5] dark:border-[#1E2738] pb-3">
              <div className="grid">
                <span
                  aria-hidden="true"
                  className="col-start-1 row-start-1 invisible pointer-events-none whitespace-pre-wrap break-words text-2xl sm:text-3xl font-bold leading-tight tracking-tight"
                >
                  {(note.title || 'Untitled') + ' '}
                </span>
                <textarea
                  rows={1}
                  value={note.title}
                  onChange={(e) =>
                    onUpdateNote({
                      ...note,
                      title: e.target.value.replace(/\r?\n/g, ' '),
                      updatedAt: new Date().toISOString(),
                    })
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && note.blocks[0]) {
                      e.preventDefault();
                      setEditingBlockId(note.blocks[0].id);
                    }
                  }}
                  placeholder="Untitled"
                  aria-label="Note title"
                  className="col-start-1 row-start-1 w-full h-full resize-none overflow-hidden bg-transparent text-2xl sm:text-3xl font-bold leading-tight tracking-tight text-slate-900 dark:text-white placeholder:text-slate-300 dark:placeholder:text-slate-600 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <AnimatePresence initial={false}>
                  {note.tags.map((t) => (
                    <motion.span
                      key={t}
                      initial={{ opacity: 0, scale: 0.85, x: -4 }}
                      animate={{ opacity: 1, scale: 1, x: 0 }}
                      exit={{ opacity: 0, scale: 0.85 }}
                      transition={{ type: 'spring', stiffness: 520, damping: 34 }}
                      className="inline-flex items-center gap-1"
                    >
                      <span className="text-[#3F9E14] dark:text-[#80FF3B]">#{t}</span>
                      <button
                        type="button"
                        onClick={() => {
                          haptics.soft();
                          onUpdateNote({ ...note, tags: note.tags.filter((x) => x !== t) });
                        }}
                        className="no-print text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
                        aria-label={`Remove tag ${t}`}
                      >
                        ×
                      </button>
                    </motion.span>
                  ))}
                </AnimatePresence>
                <form
                  className="no-print inline-flex items-center"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = sanitizeTagInput(tagInput);
                    if (clean && !note.tags.includes(clean)) {
                      onUpdateNote({ ...note, tags: [...note.tags, clean] });
                    }
                    setTagInput('');
                  }}
                >
                  <input
                    value={tagInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.endsWith(',')) {
                        const clean = sanitizeTagInput(val.slice(0, -1));
                        if (clean && !note.tags.includes(clean)) {
                          onUpdateNote({ ...note, tags: [...note.tags, clean] });
                        }
                        setTagInput('');
                      } else {
                        setTagInput(val);
                      }
                    }}
                    placeholder="+ add tag"
                    aria-label="Add tag"
                    className="w-24 bg-transparent text-xs text-slate-500 dark:text-slate-400 placeholder:text-slate-400 focus:outline-none focus:text-slate-900 dark:focus:text-white"
                  />
                </form>
              </div>
            </div>

            {/* Inline AI Status / Error Banner */}
            {(aiBusyLabel || inlineError) && (
              <div
                className={`no-print px-3.5 py-2.5 rounded-xl text-xs flex items-center justify-between gap-2 border ${
                  inlineError
                    ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                    : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                }`}
              >
                <span className="flex items-center gap-2">
                  {aiBusyLabel && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{inlineError || aiBusyLabel}</span>
                </span>
                {inlineError && (
                  <button
                    type="button"
                    onClick={() => setInlineError(null)}
                    className="text-xs underline cursor-pointer"
                  >
                    Dismiss
                  </button>
                )}
              </div>
            )}

            {/* Highlight-to-Ask AI Result Card */}
            <AnimatePresence>
              {selectionReply && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.985 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="no-print rounded-xl p-4 bg-[#F4F9F1] dark:bg-[#121D15] border border-[#CBE7BD] dark:border-[#244029] space-y-2"
                >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E7D10] dark:text-[#80FF3B]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span className="capitalize">{selectionReply.action.replace('-', ' ')}</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        insertBlockAfter(selectionState?.blockId || null, {
                          id: `blk-${Date.now()}`,
                          type: 'callout',
                          calloutTone: 'tip',
                          content: selectionReply.text,
                        });
                        setSelectionReply(null);
                        setSelectionState(null);
                      }}
                      className="text-xs font-medium text-[#2E7D10] dark:text-[#80FF3B] hover:underline cursor-pointer"
                    >
                      Insert into Note
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectionReply(null)}
                      className="text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                  {selectionReply.text}
                </p>
              </motion.div>
              )}
            </AnimatePresence>

            {/* Structured Blocks with Drag-and-Drop + Up/Down + Alt+Arrow Reordering */}
            <div className="space-y-2.5 pl-0 sm:pl-7">
              <AnimatePresence initial={false}>
                {note.blocks.map((block, blockIdx) => {
                  const isConceptMatch =
                    highlightedKeyword &&
                    block.content.toLowerCase().includes(highlightedKeyword.toLowerCase());
                  const isDropTarget = dropTargetBlockId === block.id && dragBlockId !== block.id;

                  return (
                    <motion.div
                      key={block.id}
                      initial={{ opacity: 0, y: 8, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.985 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      ref={(el) => {
                        blockRefs.current[block.id] = el;
                      }}
                    onKeyDown={(e) => handleBlockKeyReorder(blockIdx, e)}
                    onDragOver={(e) => {
                      if (!dragBlockId || dragBlockId === block.id) return;
                      e.preventDefault();
                      setDropTargetBlockId(block.id);
                    }}
                    onDragLeave={() => {
                      if (dropTargetBlockId === block.id) setDropTargetBlockId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (!dragBlockId || dragBlockId === block.id) return;
                      const fromIdx = note.blocks.findIndex((b) => b.id === dragBlockId);
                      const toIdx = note.blocks.findIndex((b) => b.id === block.id);
                      moveBlockByIndex(fromIdx, toIdx);
                      setDragBlockId(null);
                      setDropTargetBlockId(null);
                    }}
                    className={`group relative rounded-xl transition-all ${
                      isConceptMatch
                        ? 'ring-2 ring-[#3F9E14] dark:ring-[#80FF3B] bg-[#F2FAE9] dark:bg-[#132216] p-2 -mx-2'
                        : ''
                    } ${
                      isDropTarget
                        ? 'border-t-2 border-[#3F9E14] dark:border-[#80FF3B] pt-1'
                        : ''
                    } ${dragBlockId === block.id ? 'opacity-50' : ''}`}
                  >
                    {/* Left Gutter Block Controls (Desktop/Tablet sm+ without clipping mobile edge) */}
                    <div className="no-print hidden sm:flex opacity-0 group-hover:opacity-100 focus-within:opacity-100 absolute -left-8 top-1 flex-col items-center gap-0.5 transition-opacity">
                      <div
                        draggable
                        onDragStart={() => setDragBlockId(block.id)}
                        onDragEnd={() => {
                          setDragBlockId(null);
                          setDropTargetBlockId(null);
                        }}
                        title="Drag to reorder block (or Alt+↑ / Alt+↓)"
                        className="p-0.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-grab active:cursor-grabbing"
                      >
                        <GripVertical className="w-3.5 h-3.5" />
                      </div>
                      <button
                        type="button"
                        disabled={blockIdx === 0}
                        onClick={() => moveBlockByIndex(blockIdx, blockIdx - 1)}
                        title="Move block up (Alt+↑)"
                        className="p-0.5 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={blockIdx === note.blocks.length - 1}
                        onClick={() => moveBlockByIndex(blockIdx, blockIdx + 1)}
                        title="Move block down (Alt+↓)"
                        className="p-0.5 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteBlock(block.id)}
                        title="Delete block"
                        className="p-0.5 rounded text-slate-400 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>

                    {block.type === 'heading' && (
                      <input
                        autoFocus={editingBlockId === block.id}
                        value={block.content}
                        onSelect={(e) => handleTextSelect(block.id, e)}
                        onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                        placeholder="Heading"
                        className="w-full bg-transparent text-lg font-semibold text-slate-900 dark:text-white placeholder:text-slate-300 dark:placeholder:text-slate-600 pt-2 focus:outline-none"
                      />
                    )}

                    {block.type === 'paragraph' && (
                      !block.content.trim() && !editAllMode ? (
                        /* Clean borderless ghost-placeholder canvas when empty — disappears instantly on first keystroke */
                        <textarea
                          autoFocus={editingBlockId === block.id}
                          rows={3}
                          value={block.content}
                          onFocus={() => setEditingBlockId(block.id)}
                          onBlur={() => {
                            if (!slashBlockId) setEditingBlockId(null);
                          }}
                          onKeyDown={(e) => {
                            if (
                              e.key === 'Backspace' &&
                              !block.content &&
                              note.blocks.length > 1 &&
                              blockIdx > 0
                            ) {
                              e.preventDefault();
                              const prevId = note.blocks[blockIdx - 1]?.id || null;
                              deleteBlock(block.id);
                              setEditingBlockId(prevId);
                              return;
                            }
                            if (slashBlockId === block.id && filteredSlash.length > 0) {
                              if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                setSlashSelectedIndex((prev) =>
                                  cycleListIndex(prev, 1, filteredSlash.length),
                                );
                                return;
                              }
                              if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                setSlashSelectedIndex((prev) =>
                                  cycleListIndex(prev, -1, filteredSlash.length),
                                );
                                return;
                              }
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const picked = filteredSlash[slashSelectedIndex] || filteredSlash[0];
                                if (picked) void executeSlashCommand(block.id, picked);
                                return;
                              }
                              if (e.key === 'Escape') {
                                e.preventDefault();
                                setSlashBlockId(null);
                                return;
                              }
                            }
                          }}
                          onChange={(e) => {
                            const v = e.target.value;
                            updateBlock(block.id, { content: v });
                            if (v.startsWith('/')) {
                              setSlashBlockId(block.id);
                              setSlashFilter(v);
                              setSlashSelectedIndex(0);
                            } else if (slashBlockId === block.id) {
                              setSlashBlockId(null);
                            }
                          }}
                          placeholder="Start writing, or type '/' for headings, math, tables, and AI..."
                          className="w-full bg-transparent text-[15px] leading-relaxed text-slate-800 dark:text-slate-100 placeholder:text-slate-300 dark:placeholder:text-slate-600 resize-none focus:outline-none py-1"
                        />
                      ) : editAllMode || editingBlockId === block.id ? (
                        <div className="space-y-1.5 rounded-xl border border-[#DCE3EC] dark:border-[#243044] bg-[#FAFBFD] dark:bg-[#121926] p-2.5">
                          {/* Beginner-friendly 1-Click Formatting Mini-Bar */}
                          <div className="no-print flex flex-wrap items-center justify-between gap-1.5 pb-1.5 border-b border-[#EAEFF5] dark:border-[#1E2738]">
                            <div className="flex flex-wrap items-center gap-1">
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() =>
                                  updateBlock(block.id, {
                                    content: `${block.content}${block.content.endsWith(' ') || !block.content ? '' : ' '}**important term**`,
                                  })
                                }
                                title="Insert bold text"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#1E293D] cursor-pointer"
                              >
                                <Bold className="w-3 h-3" />
                                <span>Bold</span>
                              </button>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() =>
                                  updateBlock(block.id, {
                                    content: `${block.content}${block.content.endsWith(' ') || !block.content ? '' : ' '}$x^2 + y^2$`,
                                  })
                                }
                                title="Insert inline math formula"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#1E293D] cursor-pointer"
                              >
                                <Sigma className="w-3 h-3" />
                                <span>Inline Math</span>
                              </button>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() =>
                                  updateBlock(block.id, {
                                    content: `${block.content}${block.content.endsWith(' ') || !block.content ? '' : ' '}\`code\``,
                                  })
                                }
                                title="Insert inline code"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#1E293D] cursor-pointer"
                              >
                                <Code2 className="w-3 h-3" />
                                <span>Code</span>
                              </button>
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => updateBlock(block.id, { type: 'callout', calloutTone: 'exam' })}
                                title="Convert block into an Exam Tip Callout"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-100/70 dark:hover:bg-amber-950/40 cursor-pointer"
                              >
                                <AlertTriangle className="w-3 h-3" />
                                <span>Exam Tip</span>
                              </button>
                            </div>
                            <div className="flex items-center gap-1">
                              {/* Mobile-accessible block reorder & delete when editing */}
                              <div className="sm:hidden inline-flex items-center gap-0.5 mr-1">
                                <button
                                  type="button"
                                  disabled={blockIdx === 0}
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => moveBlockByIndex(blockIdx, blockIdx - 1)}
                                  aria-label="Move block up"
                                  className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-25 cursor-pointer"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={blockIdx === note.blocks.length - 1}
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => moveBlockByIndex(blockIdx, blockIdx + 1)}
                                  aria-label="Move block down"
                                  className="p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-25 cursor-pointer"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                {note.blocks.length > 1 && (
                                  <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => deleteBlock(block.id)}
                                    aria-label="Delete block"
                                    className="p-1 rounded text-slate-400 hover:text-red-500 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                              {!editAllMode && (
                                <button
                                  type="button"
                                  onClick={() => setEditingBlockId(null)}
                                  className="px-2 py-0.5 rounded text-[11px] font-semibold text-[#2E7D10] dark:text-[#80FF3B] hover:bg-[#E8F5E2] dark:hover:bg-[#16291A] cursor-pointer"
                                >
                                  Done
                                </button>
                              )}
                            </div>
                          </div>
                          <textarea
                            autoFocus={editingBlockId === block.id}
                            rows={estimateTextareaRows(block.content, 72, 2)}
                            value={block.content}
                            onBlur={() => {
                              if (!editAllMode && !slashBlockId) {
                                setEditingBlockId(null);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (slashBlockId === block.id && filteredSlash.length > 0) {
                                if (e.key === 'ArrowDown') {
                                  e.preventDefault();
                                  setSlashSelectedIndex((prev) =>
                                    cycleListIndex(prev, 1, filteredSlash.length),
                                  );
                                  return;
                                }
                                if (e.key === 'ArrowUp') {
                                  e.preventDefault();
                                  setSlashSelectedIndex((prev) =>
                                    cycleListIndex(prev, -1, filteredSlash.length),
                                  );
                                  return;
                                }
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const picked = filteredSlash[slashSelectedIndex] || filteredSlash[0];
                                  if (picked) void executeSlashCommand(block.id, picked);
                                  return;
                                }
                                if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setSlashBlockId(null);
                                  return;
                                }
                              }
                            }}
                            onSelect={(e) => handleTextSelect(block.id, e)}
                            onChange={(e) => {
                              const v = e.target.value;
                              updateBlock(block.id, { content: v });
                              if (v.startsWith('/')) {
                                setSlashBlockId(block.id);
                                setSlashFilter(v);
                                setSlashSelectedIndex(0);
                              } else if (slashBlockId === block.id) {
                                setSlashBlockId(null);
                              }
                            }}
                            placeholder="Start writing, or type '/' for commands..."
                            className="w-full bg-transparent text-[15px] leading-relaxed text-slate-800 dark:text-slate-100 placeholder:text-slate-300 dark:placeholder:text-slate-600 resize-none focus:outline-none"
                          />
                        </div>
                      ) : (
                        <div
                          onMouseUp={() => {
                            const sel = window.getSelection();
                            const text = sel?.toString().trim() || '';
                            if (text.length >= 4 && sel && sel.rangeCount > 0) {
                              const rect = sel.getRangeAt(0).getBoundingClientRect();
                              const pos = clampFloatingToolbar(rect);
                              setSelectionState({
                                text,
                                blockId: block.id,
                                top: pos.top,
                                left: pos.left,
                              });
                            }
                          }}
                          onClick={() => {
                            const sel = window.getSelection()?.toString().trim();
                            if (sel && sel.length >= 4) return;
                            setEditingBlockId(block.id);
                          }}
                          className="rounded-lg px-2 py-1 -mx-2 text-[15px] leading-relaxed text-slate-700 dark:text-slate-200 hover:bg-slate-50/90 dark:hover:bg-[#131B28] transition-colors cursor-text"
                        >
                          {hasBlockMarkdownSyntax(block.content) ? (
                            <MarkdownMathRenderer text={block.content} />
                          ) : (
                            <RichMathText text={block.content} />
                          )}
                        </div>
                      )
                    )}

                    {block.type === 'checklist' && (
                      <div className="flex items-start gap-2.5 py-0.5">
                        <input
                          key={`${block.id}-${block.checked ? 'chk' : 'unchk'}`}
                          type="checkbox"
                          checked={Boolean(block.checked)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              haptics.success();
                            } else {
                              haptics.soft();
                            }
                            updateBlock(block.id, { checked: e.target.checked });
                          }}
                          className={`mt-1.5 w-4 h-4 accent-[#3F9E14] dark:accent-[#80FF3B] cursor-pointer ${
                            block.checked ? 'be-check-pop' : ''
                          }`}
                        />
                        {editAllMode || editingBlockId === block.id || !block.content.trim() ? (
                          <input
                            autoFocus={editingBlockId === block.id}
                            value={block.content}
                            onBlur={() => {
                              if (!editAllMode) setEditingBlockId(null);
                            }}
                            onSelect={(e) => handleTextSelect(block.id, e)}
                            onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                            placeholder="To-do or revision item..."
                            className={`flex-1 bg-transparent text-sm py-0.5 placeholder:text-slate-300 dark:placeholder:text-slate-600 focus:outline-none ${
                              block.checked
                                ? 'line-through text-slate-400'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          />
                        ) : (
                          <div
                            onClick={() => setEditingBlockId(block.id)}
                            className={`flex-1 text-sm py-0.5 cursor-text ${
                              block.checked
                                ? 'line-through text-slate-400'
                                : 'text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <RichMathText text={block.content} />
                          </div>
                        )}
                      </div>
                    )}

                    {block.type === 'callout' && (
                      <div
                        className={`rounded-xl p-3.5 border flex items-start gap-3 ${
                          block.calloutTone === 'exam'
                            ? 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/60'
                            : block.calloutTone === 'tip'
                              ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/60'
                              : 'bg-sky-50/70 dark:bg-sky-950/25 border-sky-200 dark:border-sky-800/60'
                        }`}
                      >
                        {block.calloutTone === 'exam' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        ) : block.calloutTone === 'tip' ? (
                          <Lightbulb className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                        )}
                        {editAllMode || editingBlockId === block.id || !block.content.trim() ? (
                          <textarea
                            autoFocus={editingBlockId === block.id}
                            rows={estimateTextareaRows(block.content, 68, 2)}
                            value={block.content}
                            onBlur={() => {
                              if (!editAllMode) setEditingBlockId(null);
                            }}
                            onSelect={(e) => handleTextSelect(block.id, e)}
                            onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                            placeholder="Write an exam tip, key rule, or warning..."
                            className="flex-1 bg-transparent text-sm leading-relaxed text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:outline-none"
                          />
                        ) : (
                          <div
                            onMouseUp={() => {
                              const sel = window.getSelection();
                              const text = sel?.toString().trim() || '';
                              if (text.length >= 4 && sel && sel.rangeCount > 0) {
                                const rect = sel.getRangeAt(0).getBoundingClientRect();
                                const pos = clampFloatingToolbar(rect);
                                setSelectionState({
                                  text,
                                  blockId: block.id,
                                  top: pos.top,
                                  left: pos.left,
                                });
                              }
                            }}
                            onClick={() => {
                              const sel = window.getSelection()?.toString().trim();
                              if (sel && sel.length >= 4) return;
                              setEditingBlockId(block.id);
                            }}
                            className="flex-1 min-w-0 text-sm leading-relaxed text-slate-800 dark:text-slate-100 cursor-text"
                          >
                            {hasBlockMarkdownSyntax(block.content) ? (
                              <MarkdownMathRenderer text={block.content} compact />
                            ) : (
                              <RichMathText text={block.content} />
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {block.type === 'latex' && (
                      <div className="rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] bg-[#F8FAFC] dark:bg-[#121926] px-3 sm:px-4 py-3 space-y-2 transition-colors hover:border-[#3F9E14]/45 dark:hover:border-[#80FF3B]/35">
                        {block.content.trim() ? (
                          <div
                            role="button"
                            tabIndex={0}
                            title="Click to edit LaTeX equation"
                            onClick={() => setEditingBlockId(block.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setEditingBlockId(block.id);
                              }
                            }}
                            className="group/latex relative cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
                          >
                            <LatexBlock expression={block.content} />
                            {!editAllMode && editingBlockId !== block.id && (
                              <span className="no-print pointer-events-none absolute top-0 right-0 text-[10px] font-medium text-slate-400 opacity-0 group-hover/latex:opacity-100 transition-opacity">
                                Edit
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="text-center py-2 text-xs text-slate-400 dark:text-slate-500 italic">
                            Type a LaTeX equation below to preview it live (e.g. E = mc^2)
                          </div>
                        )}
                        {(editAllMode || editingBlockId === block.id || !block.content.trim()) && (
                          <div className="no-print flex items-center gap-1.5">
                            <input
                              autoFocus={editingBlockId === block.id}
                              value={block.content}
                              onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape' || e.key === 'Enter') {
                                  e.preventDefault();
                                  setEditingBlockId(null);
                                }
                              }}
                              onBlur={() => {
                                if (!editAllMode) setEditingBlockId(null);
                              }}
                              placeholder="LaTeX expression e.g. \int_0^\infty e^{-x^2} dx = \frac{\sqrt{\pi}}{2}"
                              className="flex-1 min-w-0 bg-white dark:bg-[#0D131D] border border-[#E2E8F0] dark:border-[#243044] rounded-lg px-3 py-1.5 font-mono text-xs text-slate-700 dark:text-slate-300 placeholder:text-slate-400 focus:outline-none focus:border-[#3F9E14]"
                            />
                            {!editAllMode && block.content.trim() && (
                              <button
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  setEditingBlockId(null);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-[#80FF3B] text-white dark:text-zinc-950 text-[11px] font-semibold cursor-pointer shrink-0"
                              >
                                Done
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {block.type === 'code' && (
                      <div className="rounded-xl border border-slate-800 bg-[#0D1117] text-slate-100 overflow-hidden">
                        <div className="px-3.5 py-1.5 border-b border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                          <span className="font-mono">{block.language || 'code'}</span>
                          <div className="no-print flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                haptics.success();
                                void copyTextToClipboard(block.content);
                                setCopiedCodeBlockId(block.id);
                                setTimeout(() => setCopiedCodeBlockId(null), 1600);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white transition-colors cursor-pointer"
                            >
                              {copiedCodeBlockId === block.id ? (
                                <>
                                  <Check className="w-3 h-3 text-[#80FF3B]" />
                                  <span className="text-[#80FF3B]">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                            <select
                              value={block.language || 'typescript'}
                              onChange={(e) => updateBlock(block.id, { language: e.target.value })}
                              className="bg-transparent text-slate-400 focus:outline-none cursor-pointer"
                            >
                              <option value="typescript">typescript</option>
                              <option value="python">python</option>
                              <option value="cpp">cpp</option>
                              <option value="sql">sql</option>
                              <option value="text">diagram</option>
                            </select>
                          </div>
                        </div>
                        <textarea
                          autoFocus={editingBlockId === block.id}
                          rows={Math.max(3, block.content.split('\n').length + 1)}
                          value={block.content}
                          onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                          placeholder="// Write or paste your code snippet..."
                          spellCheck={false}
                          className="w-full p-3.5 bg-transparent font-mono text-xs leading-relaxed text-emerald-300 placeholder:text-slate-600 resize-none focus:outline-none"
                        />
                      </div>
                    )}

                    {block.type === 'table' && block.rows && (
                      <div className="rounded-xl border border-[#DCE3EC] dark:border-[#222C3E] overflow-hidden">
                        <div className="px-3.5 py-2 bg-[#F6F8FB] dark:bg-[#131A26] border-b border-[#DCE3EC] dark:border-[#222C3E] flex items-center justify-between gap-2">
                          <input
                            value={block.content}
                            onChange={(e) => updateBlock(block.id, { content: e.target.value })}
                            placeholder="Table title..."
                            className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-slate-700 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none"
                          />
                          <div className="no-print flex items-center gap-2 shrink-0">
                            {(block.rows[0]?.length ?? 0) < 6 && (
                              <button
                                type="button"
                                onClick={() => {
                                  haptics.soft();
                                  updateBlock(block.id, {
                                    rows: addTableColumn(block.rows || [], 6),
                                  });
                                }}
                                className="text-[11px] font-medium text-slate-500 hover:text-[#3F9E14] dark:text-slate-400 dark:hover:text-[#80FF3B] cursor-pointer whitespace-nowrap"
                              >
                                + Col
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                haptics.soft();
                                const cols = block.rows?.[0]?.length || 3;
                                updateBlock(block.id, {
                                  rows: [...(block.rows || []), Array(cols).fill('')],
                                });
                              }}
                              className="text-[11px] font-medium text-[#3F9E14] dark:text-[#80FF3B] cursor-pointer whitespace-nowrap"
                            >
                              + Row
                            </button>
                          </div>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs border-collapse">
                            <tbody>
                              {block.rows.map((row, rIdx) => (
                                <tr
                                  key={rIdx}
                                  className={
                                    rIdx === 0
                                      ? 'bg-slate-50 dark:bg-[#161F2E] font-semibold'
                                      : 'group/row border-t border-[#E6ECF4] dark:border-[#1E2738]'
                                  }
                                >
                                  {row.map((cell, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className="p-2 border-r last:border-r-0 border-[#E6ECF4] dark:border-[#1E2738]"
                                    >
                                      <input
                                        value={cell}
                                        placeholder={rIdx === 0 ? `Header ${cIdx + 1}` : 'Enter value...'}
                                        onChange={(e) => {
                                          const nextRows = block.rows!.map((r, ri) =>
                                            ri === rIdx
                                              ? r.map((c, ci) => (ci === cIdx ? e.target.value : c))
                                              : r,
                                          );
                                          updateBlock(block.id, { rows: nextRows });
                                        }}
                                        className="w-full min-w-[72px] bg-transparent text-slate-800 dark:text-slate-200 placeholder:text-slate-300 dark:placeholder:text-slate-600 focus:outline-none"
                                      />
                                    </td>
                                  ))}
                                  {block.rows!.length > 2 && (
                                    <td className="no-print w-6 px-1 text-center border-l border-[#E6ECF4] dark:border-[#1E2738]">
                                      {rIdx > 0 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateBlock(block.id, {
                                              rows: removeTableRow(block.rows!, rIdx),
                                            })
                                          }
                                          aria-label={`Remove row ${rIdx}`}
                                          className="opacity-40 group-hover/row:opacity-100 text-slate-400 hover:text-red-500 cursor-pointer"
                                        >
                                          <X className="w-3 h-3 mx-auto" />
                                        </button>
                                      )}
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {block.type === 'anchor' && (
                      <button
                        type="button"
                        onClick={() => jumpToAnchor(block)}
                        className="inline-flex max-w-full items-start sm:items-center gap-2 px-3 py-1.5 rounded-lg bg-[#EEF6EA] dark:bg-[#142516] border border-[#C6E4B7] dark:border-[#244329] text-xs font-medium text-left text-[#2A720F] dark:text-[#80FF3B] hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        <Bookmark className="w-3.5 h-3.5 shrink-0 mt-0.5 sm:mt-0" />
                        <span className="font-mono-tabular min-w-0 break-words">
                          {block.anchorLabel || block.content}
                        </span>
                      </button>
                    )}

                    {/* Floating Slash Command Menu (Keyboard-navigable with ↑ / ↓ / Enter / Esc) */}
                    <AnimatePresence>
                      {slashBlockId === block.id && filteredSlash.length > 0 && (
                        <motion.div
                          initial={{ opacity: 0, y: -4, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -4, scale: 0.98 }}
                          transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                          className="no-print absolute left-0 top-full mt-1.5 z-30 w-72 max-w-[calc(100vw-2rem)] max-h-[min(55dvh,280px)] overflow-y-auto overscroll-contain rounded-xl bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#263348] shadow-2xl p-1.5 space-y-0.5 origin-top-left"
                        >
                          <div className="px-2.5 py-1 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            <span>Slash Commands</span>
                            <span className="font-mono normal-case text-[10px]">↑↓ · ↵</span>
                          </div>
                          {filteredSlash.map((item, idx) => {
                            const active = idx === slashSelectedIndex;
                            return (
                              <button
                                key={item.cmd}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onMouseEnter={() => setSlashSelectedIndex(idx)}
                                onClick={() => void executeSlashCommand(block.id, item)}
                                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#EEF6EA] dark:bg-[#152518] text-slate-950 dark:text-white'
                                    : 'hover:bg-slate-100 dark:hover:bg-[#1D283A]'
                                }`}
                              >
                                <div>
                                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                    {item.label}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {item.hint}
                                  </div>
                                </div>
                                <span className="font-mono text-[10px] text-[#3F9E14] dark:text-[#80FF3B] shrink-0">
                                  {item.cmd}
                                </span>
                              </button>
                            );
                          })}
                        </motion.div>
                      )}
                    </AnimatePresence>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>

            {/* Whisper-Clean Inline Block Insertion Strip */}
            <div className="no-print pt-4 border-t border-[#E7EDF5] dark:border-[#1E2738]">
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 mr-1">
                  Add
                </span>
                {[
                  { type: 'paragraph' as BlockType, label: 'Text', icon: Plus },
                  { type: 'heading' as BlockType, label: 'Heading', icon: Heading2 },
                  { type: 'checklist' as BlockType, label: 'Checklist', icon: CheckSquare },
                  { type: 'callout' as BlockType, label: 'Callout', icon: AlertTriangle },
                  { type: 'latex' as BlockType, label: 'Math', icon: Sigma },
                  { type: 'code' as BlockType, label: 'Code', icon: Code2 },
                  { type: 'table' as BlockType, label: 'Table', icon: Table2 },
                ].map((btn) => {
                  const Icon = btn.icon;
                  return (
                    <button
                      key={btn.type}
                      type="button"
                      onClick={() => {
                        haptics.soft();
                        addBlockOfType(btn.type);
                      }}
                      className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-[#EEF3F9] dark:hover:bg-[#161F2F] hover:text-slate-950 dark:hover:text-white active:scale-[0.95] transition-all cursor-pointer whitespace-nowrap"
                    >
                      <Icon className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#3F9E14] dark:group-hover:text-[#80FF3B] transition-all duration-150 group-hover:scale-110" />
                      <span>{btn.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Highlight-to-Ask AI Toolbar with Language Selector */}
      <AnimatePresence>
        {selectionState && (
          <motion.div
            ref={selectionBarRef}
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.96 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            style={{ top: selectionState.top, left: selectionState.left }}
            className="no-print fixed z-[48] flex flex-wrap items-center gap-1 p-1 rounded-xl bg-zinc-900/98 text-white border border-white/15 shadow-2xl max-w-[95vw]"
          >
            {[
              { id: 'explain-simply' as const, label: 'Explain Simply' },
              { id: 'real-world-example' as const, label: 'Example' },
              { id: 'fix-grammar' as const, label: 'Fix Grammar' },
              { id: 'quiz' as const, label: 'Quick Check' },
            ].map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={() => {
                  haptics.action();
                  void runHighlightAction(act.id);
                }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium hover:bg-white/15 active:scale-95 transition-all whitespace-nowrap cursor-pointer"
              >
                {act.label}
              </button>
            ))}
            <div className="inline-flex items-center rounded-lg bg-white/10 pl-1.5 pr-0.5 py-0.5 gap-1">
              <select
                value={translateLang}
                onChange={(e) => setTranslateLang(e.target.value)}
                aria-label="Target translation language"
                className="bg-transparent text-[11px] text-white/90 focus:outline-none cursor-pointer"
              >
                {TRANSLATE_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang} className="text-slate-900">
                    {lang}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void runHighlightAction('translate')}
                className="px-2 py-0.5 rounded-md bg-[#80FF3B] text-zinc-950 text-[11px] font-semibold hover:bg-[#95ff5c] active:scale-95 transition-all whitespace-nowrap cursor-pointer"
              >
                Translate
              </button>
            </div>
            <button
              type="button"
              onClick={() => setSelectionState(null)}
              className="p-1 text-white/60 hover:text-white cursor-pointer"
              aria-label="Close highlight toolbar"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
