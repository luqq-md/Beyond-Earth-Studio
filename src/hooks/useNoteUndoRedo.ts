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
  const stacksRef = useRef<Record<string, HistoryBucket>>(stacks);
  stacksRef.current = stacks;
  const lastPushAtRef = useRef<Record<string, number>>({});

  const recordSnapshot = useCallback((previousNote: Note, nextNote: Note) => {
    if (
      previousNote.title === nextNote.title &&
      previousNote.folder === nextNote.folder &&
      previousNote.isFavorite === nextNote.isFavorite &&
      previousNote.tags.length === nextNote.tags.length &&
      previousNote.blocks === nextNote.blocks
    ) {
      return;
    }

    const now = Date.now();
    const lastPush = lastPushAtRef.current[nextNote.id] || 0;
    const structuralChange =
      previousNote.blocks.length !== nextNote.blocks.length ||
      previousNote.title !== nextNote.title ||
      previousNote.isFavorite !== nextNote.isFavorite ||
      previousNote.tags.length !== nextNote.tags.length;

    if (!structuralChange && now - lastPush <= TYPING_COALESCE_MS) {
      return;
    }

    lastPushAtRef.current[nextNote.id] = now;
    setStacks((prev) => {
      const bucket = prev[nextNote.id] || { past: [], future: [] };
      const updated: Record<string, HistoryBucket> = {
        ...prev,
        [nextNote.id]: {
          past: [...bucket.past.slice(-(MAX_HISTORY_PER_NOTE - 1)), previousNote],
          future: [],
        },
      };
      stacksRef.current = updated;
      return updated;
    });
  }, []);

  const popUndo = useCallback((activeNote: Note | null): Note | null => {
    if (!activeNote) return null;
    const bucket = stacksRef.current[activeNote.id];
    if (!bucket || bucket.past.length === 0) return null;

    const previous = bucket.past[bucket.past.length - 1];
    const nextStacks: Record<string, HistoryBucket> = {
      ...stacksRef.current,
      [activeNote.id]: {
        past: bucket.past.slice(0, -1),
        future: [activeNote, ...bucket.future.slice(0, MAX_HISTORY_PER_NOTE - 1)],
      },
    };
    stacksRef.current = nextStacks;
    setStacks(nextStacks);
    return previous;
  }, []);

  const popRedo = useCallback((activeNote: Note | null): Note | null => {
    if (!activeNote) return null;
    const bucket = stacksRef.current[activeNote.id];
    if (!bucket || bucket.future.length === 0) return null;

    const next = bucket.future[0];
    const nextStacks: Record<string, HistoryBucket> = {
      ...stacksRef.current,
      [activeNote.id]: {
        past: [...bucket.past.slice(-(MAX_HISTORY_PER_NOTE - 1)), activeNote],
        future: bucket.future.slice(1),
      },
    };
    stacksRef.current = nextStacks;
    setStacks(nextStacks);
    return next;
  }, []);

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
