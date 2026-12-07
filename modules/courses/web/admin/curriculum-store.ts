'use client';

import { localeCodes } from '../../../../platform/i18n/locales';
import * as React from 'react';
import type { Curriculum, Locale } from '../../server/content';
import { ApiError, call } from '../lib/client';

export type Tree = Curriculum;
export type Section = Tree['sections'][number];
export type Lesson = Section['lessons'][number];
export type SaveState = 'idle' | 'saving' | 'saved' | 'failed';
type Saved = { id: string; revision: number; unpublishedLessons: string[] };

/** The course as the editor sends it: the tree without its identity, with the base revision. */
function body(tree: Tree) {
  const { id: _id, ...rest } = tree;
  void _id;
  return rest;
}

/**
 * The editable course tree with one save queue. Every change is applied
 * locally at once and saved in order, each save building on the revision the
 * previous one returned. When the course was saved elsewhere, `rebase` decides
 * how to reapply the local change onto the newest tree (the lesson editor keeps
 * its lesson; the course editor takes the newest tree and reports it).
 */
export function useCurriculum(
  initial: Tree,
  options: {
    onSaved?: (saved: Saved, tree: Tree) => void;
    onError?: (error: unknown) => void;
    rebase?: (latest: Tree, local: Tree) => Tree | null;
  } = {},
) {
  const [tree, setTree] = React.useState(initial);
  const [state, setState] = React.useState<SaveState>('idle');
  const local = React.useRef(initial);
  const revision = React.useRef(initial.revision);
  const queued = React.useRef(false);
  const running = React.useRef<Promise<void> | null>(null);
  const ok = React.useRef(true);
  const opts = React.useRef(options);
  opts.current = options;

  const flush = React.useCallback(async (): Promise<boolean> => {
    if (running.current) {
      queued.current = true;
      await running.current;
      return ok.current;
    }
    const run = (async () => {
      do {
        queued.current = false;
        setState('saving');
        const snapshot = local.current;
        try {
          const saved = await call<Saved>('PUT', `/api/admin/courses/${snapshot.id}`, { ...body(snapshot), revision: revision.current });
          revision.current = saved.revision;
          local.current = { ...local.current, revision: saved.revision };
          setTree(local.current);
          ok.current = true;
          setState(queued.current ? 'saving' : 'saved');
          opts.current.onSaved?.(saved, local.current);
        } catch (error) {
          if (error instanceof ApiError && error.code === 'stale_revision') {
            const latest = await call<Tree>('GET', `/api/admin/courses/${snapshot.id}`).catch(() => null);
            if (latest) {
              revision.current = latest.revision;
              const merged = opts.current.rebase?.(latest, local.current) ?? null;
              local.current = merged ? { ...merged, revision: latest.revision } : latest;
              setTree(local.current);
              if (merged) queued.current = true;
            }
          }
          ok.current = false;
          setState(queued.current ? 'saving' : 'failed');
          opts.current.onError?.(error);
          if (!queued.current) break;
        }
      } while (queued.current);
    })();
    running.current = run;
    try {
      await run;
    } finally {
      running.current = null;
    }
    return ok.current;
  }, []);

  /** Apply a change locally and save it; resolves after the queue has drained. */
  const commit = React.useCallback(
    (change: (tree: Tree) => Tree) => {
      local.current = change(local.current);
      setTree(local.current);
      return flush();
    },
    [flush],
  );

  /** Apply a change locally without saving (typing before the autosave fires). */
  const edit = React.useCallback((change: (tree: Tree) => Tree) => {
    local.current = change(local.current);
    setTree(local.current);
  }, []);

  return { tree, state, commit, edit, flush, current: () => local.current };
}

export const LOCALES: Locale[] = [...localeCodes];
export function translationTitles(copy: Lesson['translations']) {
  return Object.fromEntries(Object.entries(copy).map(([locale, translation]) => [locale, translation.title]));
}

/** A title in the requested language with the course's default as fallback. */
export function pick(copy: Partial<Record<Locale, string | undefined>>, lang: Locale, fallback: Locale) {
  return copy[lang]?.trim() || copy[fallback]?.trim() || Object.values(copy).find((value) => value?.trim())?.trim() || '';
}

export function lessonTitle(lesson: Lesson, lang: Locale, fallback: Locale) {
  return pick(translationTitles(lesson.translations), lang, fallback);
}

/** Lessons hidden from learners: drafts and every lesson in a draft section. */
export function hiddenLessons(tree: Tree) {
  return tree.sections.flatMap((s) => s.lessons.filter((l) => s.status === 'draft' || l.status === 'draft'));
}
