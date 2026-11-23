import { useCallback, useEffect, useState } from 'react';
import type { CenterViewMode } from '../types/workspace';

export interface WorkspaceNavEntry {
  view: CenterViewMode;
  subjectId: string;
  noteId: string;
}

interface UseWorkspaceHistoryOptions {
  initialEntry: WorkspaceNavEntry;
  onApplyEntry: (entry: WorkspaceNavEntry) => void;
  onBackAtRoot: () => void;
}

interface HistoryState {
  entries: WorkspaceNavEntry[];
  index: number;
}

function isSameEntry(a: WorkspaceNavEntry, b: WorkspaceNavEntry): boolean {
  return a.view === b.view && a.subjectId === b.subjectId && a.noteId === b.noteId;
}

/**
 * Browser / official-app style Back & Forward navigation stack for the Study Workspace.
 * Tracks view, subject, and active note transitions, supports Alt+Left / Alt+Right shortcuts,
 * and gracefully returns to the Home landing page when clicking Back at the root entry.
 */
export function useWorkspaceHistory({
  initialEntry,
  onApplyEntry,
  onBackAtRoot,
}: UseWorkspaceHistoryOptions) {
  const [history, setHistory] = useState<HistoryState>({
    entries: [initialEntry],
    index: 0,
  });

  const pushEntry = useCallback((next: WorkspaceNavEntry) => {
    setHistory((prev) => {
      const current = prev.entries[prev.index];
      if (current && isSameEntry(current, next)) {
        return prev;
      }
      const truncated = prev.entries.slice(0, prev.index + 1);
      const updated = [...truncated, next].slice(-50);
      return {
        entries: updated,
        index: updated.length - 1,
      };
    });
  }, []);

  const canGoBackInWorkspace = history.index > 0;
  const canGoForward = history.index < history.entries.length - 1;
  const previousEntry = canGoBackInWorkspace ? history.entries[history.index - 1] : null;
  const nextEntry = canGoForward ? history.entries[history.index + 1] : null;

  const goBack = useCallback(() => {
    if (history.index <= 0) {
      onBackAtRoot();
      return;
    }
    const target = history.entries[history.index - 1];
    setHistory((prev) => ({
      ...prev,
      index: Math.max(0, prev.index - 1),
    }));
    if (target) {
      onApplyEntry(target);
    }
  }, [history, onApplyEntry, onBackAtRoot]);

  const goForward = useCallback(() => {
    if (history.index >= history.entries.length - 1) return;
    const target = history.entries[history.index + 1];
    setHistory((prev) => ({
      ...prev,
      index: Math.min(prev.entries.length - 1, prev.index + 1),
    }));
    if (target) {
      onApplyEntry(target);
    }
  }, [history, onApplyEntry]);

  // Official-app Alt+ArrowLeft / Alt+ArrowRight navigation shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goBack();
      } else if (e.key === 'ArrowRight' && canGoForward) {
        e.preventDefault();
        goForward();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goBack, goForward, canGoForward]);

  return {
    pushEntry,
    goBack,
    goForward,
    canGoBackInWorkspace,
    canGoForward,
    previousEntry,
    nextEntry,
  };
}
