import { memo, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  FilePlus2,
  FileText,
  LayoutTemplate,
  Plus,
  Star,
} from 'lucide-react';
import { NOTE_TEMPLATES, type NoteTemplate } from '../../data/noteTemplates';
import { haptics } from '../../services/haptics';
import type { Note } from '../../types/workspace';
import { computeHorizontalScrollTarget } from '../../utils/workspaceHelpers';

interface NotePageTabsBarProps {
  notes: Note[];
  activeNoteId: string;
  onSelectNote: (noteId: string) => void;
  onCreateBlankNote: () => void;
  onCreateFromTemplate: (templateId: NoteTemplate['id']) => void;
}

export const NotePageTabsBar = memo(function NotePageTabsBar({
  notes,
  activeNoteId,
  onSelectNote,
  onCreateBlankNote,
  onCreateFromTemplate,
}: NotePageTabsBarProps) {
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const activeTabRef = useRef<HTMLButtonElement | null>(null);
  const didMountRef = useRef(false);

  useEffect(() => {
    const container = tabListRef.current;
    const tabEl = activeTabRef.current;
    if (!container || !tabEl) return;
    const targetLeft = computeHorizontalScrollTarget({
      containerScrollLeft: container.scrollLeft,
      containerWidth: container.clientWidth,
      itemOffsetLeft: tabEl.offsetLeft,
      itemWidth: tabEl.offsetWidth,
      padding: 8,
    });
    if (targetLeft !== null) {
      container.scrollTo({
        left: targetLeft,
        behavior: didMountRef.current ? 'smooth' : 'auto',
      });
    }
    didMountRef.current = true;
  }, [activeNoteId]);

  useEffect(() => {
    if (!templateMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setTemplateMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTemplateMenuOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [templateMenuOpen]);

  return (
    <div className="no-print px-2.5 sm:px-4 py-1 border-b border-[#DCE3EC] dark:border-[#1E2738] bg-[var(--be-env-chrome)] flex items-center justify-between gap-2 shrink-0">
      {/* Scrollable Page Tabs for Active Subject */}
      <div
        ref={tabListRef}
        role="tablist"
        aria-label="Pages in this subject"
        className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 flex-1 pr-1"
      >
        <AnimatePresence initial={false}>
          {notes.map((page) => {
            const active = page.id === activeNoteId;
            return (
              <motion.button
                key={page.id}
                ref={active ? activeTabRef : undefined}
                layout="position"
                initial={{ opacity: 0, scale: 0.9, x: -6 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: 'spring', stiffness: 520, damping: 36 }}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectNote(page.id)}
                title={page.title.trim() || 'Untitled'}
                className={`relative inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs transition-colors duration-150 active:scale-[0.96] cursor-pointer shrink-0 max-w-[148px] sm:max-w-[200px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] ${
                  active
                    ? 'text-slate-950 dark:text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-white/75 dark:hover:bg-[#131B28] hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="active-page-tab"
                    transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                    className="absolute inset-0 rounded-lg bg-white dark:bg-[#162032] border border-[#DCE3EC] dark:border-[#2B3952] shadow-2xs"
                  />
                )}
                {page.isFavorite ? (
                  <Star
                    className="relative z-10 w-3 h-3 text-amber-500 shrink-0 be-check-pop"
                    fill="currentColor"
                  />
                ) : (
                  <FileText
                    className={`relative z-10 w-3 h-3 shrink-0 transition-colors ${
                      active ? 'text-[#3F9E14] dark:text-[#80FF3B]' : 'text-slate-400'
                    }`}
                  />
                )}
                <span className="relative z-10 truncate">{page.title.trim() || 'Untitled'}</span>
              </motion.button>
            );
          })}
        </AnimatePresence>
      </div>

      {/* Pinned Right Actions: Always-reachable + New & Templates */}
      <div className="flex items-center gap-1 shrink-0 pl-1 border-l border-[#DCE3EC] dark:border-[#1E2738]">
        <button
          type="button"
          onClick={() => {
            haptics.action();
            onCreateBlankNote();
          }}
          title="Add a new blank study page"
          aria-label="New blank study page"
          className="group inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold text-[#2E7D10] dark:text-[#80FF3B] hover:bg-[#E7F4E1] dark:hover:bg-[#142718] active:scale-[0.95] transition-all cursor-pointer shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
        >
          <Plus className="w-3.5 h-3.5 shrink-0 transition-transform duration-180 group-hover:rotate-90" />
          <span className="hidden sm:inline">New</span>
        </button>

        {/* Quick Template Picker Dropdown */}
        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => {
              haptics.soft();
              setTemplateMenuOpen((v) => !v);
            }}
            aria-expanded={templateMenuOpen}
            title="Create a new page from a ready-made student template"
            className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#141C29] border border-[#DCE3EC] dark:border-[#243044] hover:border-[#3F9E14] dark:hover:border-[#80FF3B] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14]"
          >
            <LayoutTemplate className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B] shrink-0" />
            <span className="hidden sm:inline">Templates</span>
            <ChevronDown
              className={`w-3 h-3 text-slate-400 shrink-0 transition-transform duration-150 ${
                templateMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <AnimatePresence>
            {templateMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                className="absolute right-0 top-full mt-1.5 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-[#DCE3EC] dark:border-[#243044] bg-white dark:bg-[#111827] shadow-2xl py-1.5 z-50 origin-top-right"
              >
              <div className="px-3 py-1.5 border-b border-[#EEF2F6] dark:border-[#1E293B]">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Start a New Study Page
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Pick a layout so you never stare at an empty page.
                </p>
              </div>
              <div className="max-h-[min(60dvh,288px)] overflow-y-auto overscroll-contain py-1">
                {NOTE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      haptics.action();
                      onCreateFromTemplate(tpl.id);
                      setTemplateMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-[#F4F8F2] dark:hover:bg-[#16221A] transition-colors cursor-pointer flex items-start gap-2.5"
                  >
                    <FilePlus2 className="w-3.5 h-3.5 text-[#3F9E14] dark:text-[#80FF3B] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {tpl.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                        {tpl.description}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
});
