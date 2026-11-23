import { useCallback, useRef, useState } from 'react';
import type { Note } from '../types/workspace';

interface HistoryBucket {
  past: Note[];
  future: Note[];
}

const MAX_HISTORY_PER_NOTE = 40;
const TYPING_COALESCE_MS = 600;

/**
 * Pure, React StrictMode-safe per-note Undo/Redo stack.
 * Coalesces rapid typing updates into clean undo checkpoints while capturing every structural block edit immediately.
 */
export function useNoteUndoRedo() {
  const [stacks, setStacks] = useState<Record<string, HistoryBucket>>({});
  const lastPushAtRef = useRef<Record<string, number>>({});

  const recordSnapshot = useCallback((previousNote: Note, nextNote: Note) => {
    const now = Date.now();
    const lastPush = lastPushAtRef.current[nextNote.id] || 0;
    const structuralChange =
      previousNote.blocks.length !== nextNote.blocks.length ||
      previousNote.title !== nextNote.title ||
      previousNote.isFavorite !== nextNote.isFavorite;

    if (!structuralChange && now - lastPush <= TYPING_COALESCE_MS) {
      return;
    }

    lastPushAtRef.current[nextNote.id] = now;
    setStacks((prev) => {
      const bucket = prev[nextNote.id] || { past: [], future: [] };
      return {
        ...prev,
        [nextNote.id]: {
          past: [...bucket.past.slice(-(MAX_HISTORY_PER_NOTE - 1)), previousNote],
          future: [],
        },
      };
    });
  }, []);

  const popUndo = useCallback(
    (activeNote: Note | null): Note | null => {
      if (!activeNote) return null;
      const bucket = stacks[activeNote.id];
      if (!bucket || bucket.past.length === 0) return null;

      const previous = bucket.past[bucket.past.length - 1];
      setStacks((prev) => {
        const cur = prev[activeNote.id];
        if (!cur || cur.past.length === 0) return prev;
        return {
          ...prev,
          [activeNote.id]: {
            past: cur.past.slice(0, -1),
            future: [activeNote, ...cur.future.slice(0, MAX_HISTORY_PER_NOTE - 1)],
          },
        };
      });
      return previous;
    },
    [stacks],
  );

  const popRedo = useCallback(
    (activeNote: Note | null): Note | null => {
      if (!activeNote) return null;
      const bucket = stacks[activeNote.id];
      if (!bucket || bucket.future.length === 0) return null;

      const next = bucket.future[0];
      setStacks((prev) => {
        const cur = prev[activeNote.id];
        if (!cur || cur.future.length === 0) return prev;
        return {
          ...prev,
          [activeNote.id]: {
            past: [...cur.past.slice(-(MAX_HISTORY_PER_NOTE - 1)), activeNote],
            future: cur.future.slice(1),
          },
        };
      });
      return next;
    },
    [stacks],
  );

  const canUndo = useCallback(
    (noteId: string | undefined) => Boolean(noteId && (stacks[noteId]?.past.length ?? 0) > 0),
    [stacks],
  );

  const canRedo = useCallback(
    (noteId: string | undefined) => Boolean(noteId && (stacks[noteId]?.future.length ?? 0) > 0),
    [stacks],
  );

  return {
    recordSnapshot,
    popUndo,
    popRedo,
    canUndo,
    canRedo,
  };
}
