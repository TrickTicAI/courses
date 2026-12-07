'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@platform/ui';
import { usePublicSession } from '../../../../platform/frame/public-account';
import type { LibraryItem } from '../../server/views';
import { libraryAction } from '../../shared/library';
import type { CourseCardItem } from '../lib/catalogue-items';
import { CourseCard } from './course-card';

/**
 * The signed-in learner's courses, asked for after a public page loads (the page itself is the
 * same for everyone): undefined for a visitor, while loading, or outside a public page.
 */
function useOwnedCourses(locale: string) {
  const session = usePublicSession();
  const id = session ? session.user?.id : undefined;
  const [owned, setOwned] = React.useState<{ id: string; courses: Map<string, LibraryItem> } | undefined>(undefined);
  React.useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    fetch(`/api/courses/mine?locale=${locale}`, { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
      .then((response) => (response.ok ? (response.json() as Promise<LibraryItem[]>) : null))
      .then((list) => {
        if (list && !controller.signal.aborted) setOwned({ id, courses: new Map(list.map((course) => [course.id, course])) });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [id, locale]);
  // Another person signing in on this tab never sees the last one's courses.
  return id && owned?.id === id ? owned.courses : undefined;
}

/**
 * The cards fill the page's width: one course is a wide feature, two share the row, more keep
 * their column grid. A signed-in learner's own courses are marked and continue their learning.
 */
export function CourseGrid({
  locale, items, open, columns = 3, headingLevel = 3, total = items.length, lead = true,
}: {
  locale: string;
  items: CourseCardItem[];
  open: string;
  columns?: 3 | 4;
  total?: number;
  headingLevel?: 2 | 3;
  /** The grid leads the page, so its first covers are the page's main pictures; otherwise they load lazily. */
  lead?: boolean;
}) {
  const tm = useTranslations('courses.mine');
  const tc = useTranslations('courses.catalogue');
  const owned = useOwnedCourses(locale);
  return (
    <ul className={cn(
      'grid w-full gap-4',
      total > 2 && 'sm:grid-cols-2 md:grid-cols-3',
      total === 2 && 'sm:grid-cols-2',
      total > 2 && columns === 4 && 'lg:grid-cols-4',
    )}>
      {items.map((item, index) => {
        const mine = owned?.get(item.id);
        const action = mine ? libraryAction(mine, locale) : null;
        return (
          <li key={item.id} className="@container flex min-w-0">
            <CourseCard
              {...item}
              href={`/${locale}/courses/${item.slug}`}
              open={open}
              priority={lead && index < 2}
              lazy={!lead}
              featured={total === 1}
              headingLevel={headingLevel}
              owned={mine && action ? { label: mine.completed ? tm('done') : tc('owned'), href: action.href, action: tm(action.label) } : undefined}
            />
          </li>
        );
      })}
    </ul>
  );
}
