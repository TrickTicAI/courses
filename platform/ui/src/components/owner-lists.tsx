'use client';

import * as React from 'react';
import { cn } from '../lib/utils';
import { UiLink } from '../lib/link';
import { StatTile } from './data';
import { SectionPicker, rowHidden, useTabsFit } from './section-picker';

/* ---------- Saved views: a list's views as tabs with their counts ---------- */

export interface ViewTab {
  label: string;
  href: string;
  /** The count, as a number or already localized. */
  count?: number | string;
  icon?: React.ReactNode;
  current?: boolean;
}

/**
 * A list's saved views (all, learners, waiting…) as one frosted capsule of links, each with its
 * count. It sits in a Panel's toolbar beside the search. When the views do not all fit whole (a
 * phone, a long language), they become one button with the current view that opens a bottom sheet
 * of them all: a row never scrolls or clips.
 */
export function ViewTabs({ label, items, className }: { label: string; items: ViewTab[]; className?: string }) {
  const nav = React.useRef<HTMLElement>(null);
  const row = React.useRef<HTMLUListElement>(null);
  const fit = useTabsFit(nav, row);
  return (
    <nav ref={nav} aria-label={label} data-slot="view-tabs" className={cn('relative min-w-0 max-w-full', className)}>
      <ul
        ref={row}
        aria-hidden={fit === 'sheet' || undefined}
        className={cn('flex w-fit max-w-full items-center gap-1 overflow-hidden rounded-full bg-surface-2/80 p-1 ring-1 ring-line backdrop-blur-md', rowHidden(fit))}
      >
        {items.map((item) => (
          <li key={item.href} className="shrink-0">
            <UiLink
              href={item.href}
              aria-current={item.current ? 'page' : undefined}
              className={cn(
                'group/view inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium whitespace-nowrap text-fg-2 outline-none transition-colors duration-(--motion-fast)',
                'hover:text-fg focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4',
                'aria-[current=page]:bg-surface aria-[current=page]:text-fg aria-[current=page]:shadow-control',
              )}
            >
              {item.icon}
              {item.label}
              {item.count !== undefined ? (
                <span className="num min-w-5 rounded-full bg-surface-3 px-1.5 text-center text-xs font-semibold text-fg-2 group-aria-[current=page]/view:bg-brand-soft group-aria-[current=page]/view:text-on-brand-soft">
                  {item.count}
                </span>
              ) : null}
            </UiLink>
          </li>
        ))}
      </ul>
      {fit === 'sheet' || fit === null ? (
        <div className={cn('flex', fit === null && 'sm:hidden')}>
          <SectionPicker
            label={label}
            items={items.map((item) => ({ label: item.label, text: item.count === undefined ? item.label : `${item.label} (${item.count})`, icon: item.icon, count: item.count, current: item.current, href: item.href }))}
          />
        </div>
      ) : null}
    </nav>
  );
}

/* ---------- A count card that is a link, usable from a server page ---------- */

/** A StatTile that is a link as a whole. Its link element is built here, in the browser bundle, so a server page can pass a plain `href`. */
export function StatLink({ href, ...props }: Omit<React.ComponentProps<typeof StatTile>, 'render'> & { href?: string }) {
  return <StatTile {...props} render={href ? <UiLink href={href} /> : undefined} />;
}
