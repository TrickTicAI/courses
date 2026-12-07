'use client';

import * as React from 'react';
import { ChevronLeft, CircleCheck, Lock, ListTree } from 'lucide-react';
import { cn } from '../lib/utils';
import { UiLink } from '../lib/link';
import { Button } from '../components/button';
import { Progress } from '../components/feedback';
import { Sheet, SheetContent, SheetTrigger } from '../components/overlay';
import { SkipLink } from './skip-link';
import { useUiStrings } from '../lib/strings';

export interface OutlineItem {
  title: string;
  href: string;
  state: 'done' | 'current' | 'todo' | 'locked';
  /** A current or locked lesson can already be complete. */
  completed?: boolean;
  /** Duration or kind, at the end of the line. */
  meta?: string;
  /** A short second line under the title, such as when a locked lesson opens. */
  note?: React.ReactNode;
}

export interface OutlineSection {
  title: string;
  items: OutlineItem[];
  /** Leave the chapter's "done of total" count off (a quiz group). */
  uncounted?: boolean;
  /** The chapter's number as the course page shows it ("01"). */
  number?: string;
}

function StateMark({ state }: { state: OutlineItem['state'] }) {
  const t = useUiStrings();
  if (state === 'done') return <CircleCheck aria-label={t.steps.done} className="size-4.5 shrink-0 text-success" />;
  if (state === 'locked') return <Lock aria-hidden className="size-4 shrink-0 text-fg-3" />;
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-4.5 shrink-0 place-items-center rounded-full border-2',
        state === 'current' ? 'border-brand' : 'border-line-strong',
      )}
    >
      {state === 'current' ? <span className="size-2 rounded-full bg-brand" /> : null}
    </span>
  );
}

/**
 * A course's lessons with their state, by chapter: each chapter with how many
 * of its lessons are done, done lessons ticked, the current one marked with the
 * brand edge, locked ones dimmed with a lock.
 */
export function LessonOutline({ sections, onNavigate }: { sections: OutlineSection[]; onNavigate?: () => void }) {
  return (
    <div data-slot="lesson-outline" className="flex flex-col gap-4">
      {sections.map((section, si) => {
        const done = section.items.filter((item) => item.completed || item.state === 'done').length;
        return (
          <div key={si} className="flex flex-col gap-1">
            <p className="flex items-baseline gap-3 px-3 pb-1 text-sm font-semibold text-fg">
              {section.number ? <span className="num shrink-0 text-xs text-fg-3">{section.number}</span> : null}
              <span className="min-w-0 flex-1"><bdi>{section.title}</bdi></span>
              {section.uncounted ? null : (
                <span className="num shrink-0 text-xs font-medium text-fg-3">
                  {done}/{section.items.length}
                </span>
              )}
            </p>
            <ul className="flex flex-col gap-0.5">
              {section.items.map((item) => {
                const label = (
                  <>
                    <span className="min-w-0 flex-1">
                      <bdi>{item.title}</bdi>
                      {item.note ? <span className="block text-xs text-fg-3">{item.note}</span> : null}
                    </span>
                    {item.meta ? <span className="num shrink-0 text-sm text-fg-3">{item.meta}</span> : null}
                  </>
                );
                const row = 'relative flex min-h-10 items-center gap-3 rounded-md px-3 py-2 text-base';
                return (
                  <li key={item.href}>
                    {item.state === 'locked' ? (
                      <span role="link" aria-disabled="true" className={cn(row, 'text-fg-3')}>
                        <StateMark state="locked" />
                        {label}
                      </span>
                    ) : (
                      <UiLink
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={item.state === 'current' ? 'page' : undefined}
                        className={cn(
                          row,
                          'text-fg-2 outline-none transition-colors duration-(--motion-fast)',
                          'hover:bg-surface-2 hover:text-fg focus-visible:ring-2 focus-visible:ring-ring',
                          'aria-[current=page]:bg-brand-soft aria-[current=page]:font-medium aria-[current=page]:text-on-brand-soft',
                          'before:absolute before:inset-y-1.5 before:start-0 before:w-1 before:rounded-full before:bg-transparent aria-[current=page]:before:bg-brand',
                        )}
                      >
                        <StateMark state={item.completed ? 'done' : item.state} />
                        {label}
                      </UiLink>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Taking a course, the way course players are laid out: a quiet top bar (back
 * to the course page under the course's name, the course's progress), the
 * outline as a side panel on a computer and a sheet from the bottom on smaller
 * screens, the lesson in one reading column, and the lesson's way on (previous,
 * done and next) in a bar at the bottom.
 */
export function PlayerLayout({
  schoolNavigation,
  back,
  courseTitle,
  progress,
  outlineTitle,
  outline,
  footer,
  children,
}: {
  schoolNavigation?: React.ReactNode;
  back: { href: string; label: string };
  courseTitle: string;
  progress: { value: number; label: string } | null;
  outlineTitle: string;
  outline: (close: () => void) => React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <div data-slot="player" className="flex min-h-dvh flex-col bg-surface">
      <SkipLink />
      <header className="sticky top-0 z-40 border-b border-line bg-surface">
        <div className="flex h-(--header-h) items-center gap-2 px-3 sm:gap-3 sm:px-5">
          {schoolNavigation}
          <UiLink
            href={back.href}
            className="inline-flex min-w-0 items-center gap-1 rounded-full py-2 pe-1 sm:gap-1.5 sm:px-2 text-base font-semibold text-fg outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronLeft aria-hidden className={cn('icon-dir size-5 shrink-0 text-fg-2', schoolNavigation && 'lg:hidden')} />
            <span className="truncate">
              <span className="sr-only">{back.label}: </span>
              {courseTitle}
            </span>
          </UiLink>
          <div className="ms-auto flex shrink-0 items-center gap-2 sm:gap-3">
            {progress ? (
              <>
                <Progress value={progress.value} aria-label={progress.label} size="sm" className="hidden w-32 lg:flex" />
                <span className="num text-xs font-medium text-fg-2 sm:text-sm">{progress.label}</span>
              </>
            ) : null}
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger render={<Button variant="secondary" size="sm" className="lg:hidden" />}>
                <ListTree aria-hidden />
                {outlineTitle}
              </SheetTrigger>
              <SheetContent side="bottom" title={outlineTitle}>
                {outline(() => setOpen(false))}
              </SheetContent>
            </Sheet>
          </div>
        </div>
        {progress ? (
          // Phones and tablets: the course's progress as a slim brand track on
          // the header's bottom edge (the bar beside the count is desktop only).
          <div
            role="progressbar"
            aria-label={progress.label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(Math.min(100, Math.max(0, progress.value)))}
            className="absolute inset-x-0 -bottom-px h-[3px] bg-surface-3 lg:hidden"
          >
            <div
              className="h-full bg-brand transition-[width] duration-(--motion-slow) ease-out"
              style={{ width: `${Math.min(100, Math.max(0, progress.value))}%` }}
            />
          </div>
        ) : null}
      </header>
      <div className="flex flex-1">
        <nav
          aria-label={outlineTitle}
          className="sticky top-(--header-h) hidden h-[calc(100dvh-var(--header-h))] w-84 shrink-0 overflow-y-auto border-e border-line bg-canvas px-3 py-5 lg:block"
        >
          <p className="px-3 pb-4 text-xs font-semibold tracking-wide text-fg-3 uppercase">{outlineTitle}</p>
          {outline(() => {})}
        </nav>
        <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
          <div className="mx-auto flex w-full max-w-[calc(var(--prose-max)+4rem)] flex-1 flex-col gap-7 px-4 py-6 sm:px-8 sm:py-10">{children}</div>
          <div className="sticky bottom-0 border-t border-line bg-surface">
            <div className="mx-auto flex w-full max-w-[calc(var(--prose-max)+4rem)] items-center justify-between gap-3 px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-8">
              {footer}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
