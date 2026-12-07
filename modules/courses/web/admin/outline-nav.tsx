'use client';

import { useTranslations } from 'next-intl';
import { Eye } from 'lucide-react';
import { UiLink, cn } from '@platform/ui';
import type { Locale } from '../../server/content';
import { lessonTitle, pick, type Tree } from './curriculum-store';
import { AddInline } from './curriculum-client';

/**
 * The course's outline beside the writing surface: every chapter with its
 * lessons, the open lesson marked, drafts and free previews flagged, so the
 * author moves between lessons without leaving the editor (the top bar's back
 * arrow returns to the whole course).
 */
export function OutlineNav({
  locale,
  tree,
  current,
  onNavigate,
  onAdd,
}: {
  locale: Locale;
  tree: Tree;
  current: string;
  onNavigate?: () => void;
  /** Adds a lesson to a chapter and opens it. */
  onAdd?: (chapterId: string, title: string) => void;
}) {
  const t = useTranslations('courses.admin');
  const fallback = tree.defaultLocale;
  const courseHref = `/${locale}/admin/courses/${tree.id}`;
  const row =
    'relative flex min-h-9 items-start gap-2.5 rounded-md px-3 py-1.5 text-base text-fg-2 outline-none transition-colors duration-(--motion-fast) hover:bg-surface-2 hover:text-fg focus-visible:ring-2 focus-visible:ring-ring';
  return (
    <div className="flex flex-col gap-5">
      {tree.sections.map((section, si) => (
        <div key={section.id} className="flex flex-col gap-0.5">
          <p className="flex items-baseline gap-2 px-3 pb-1 text-xs font-semibold tracking-wide text-fg-3 uppercase">
            <span className="num">{String(si + 1).padStart(2, '0')}</span>
            <span className="min-w-0 truncate normal-case">{pick(section.titles, locale, fallback)}</span>
          </p>
          <ul className="flex flex-col gap-0.5">
            {section.lessons.map((lesson) => {
              const here = lesson.id === current;
              return (
                <li key={lesson.id}>
                  <UiLink
                    href={`${courseHref}/lessons/${lesson.id}`}
                    onClick={onNavigate}
                    aria-current={here ? 'page' : undefined}
                    className={cn(
                      row,
                      'aria-[current=page]:bg-brand-soft aria-[current=page]:font-medium aria-[current=page]:text-on-brand-soft',
                      'before:absolute before:inset-y-1.5 before:start-0 before:w-1 before:rounded-full before:bg-transparent aria-[current=page]:before:bg-brand',
                    )}
                  >
                    <span className="line-clamp-2 min-w-0 flex-1">{lessonTitle(lesson, locale, fallback)}</span>
                    {lesson.preview ? <Eye aria-label={t('curriculum.preview')} className="size-4 shrink-0 text-fg-3" /> : null}
                    {lesson.status === 'draft' ? (
                      <span className="shrink-0 rounded-full bg-surface-2 px-2 text-xs font-medium text-fg-3">{t('status.draft')}</span>
                    ) : null}
                  </UiLink>
                </li>
              );
            })}
          </ul>
          {onAdd ? (
            <div className="px-1 pt-1">
              <AddInline label={t('curriculum.lessonName')} button={t('curriculum.addLesson')} onAdd={(title) => onAdd(section.id, title)} />
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
