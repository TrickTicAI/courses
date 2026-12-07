'use client';

import * as React from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../lib/utils';
import { UiLink } from '../lib/link';
import { Sheet, SheetContent, SheetTrigger } from './overlay';

/* ---------- How a row of tabs fits ---------- */

/**
 * `row`: every tab shows whole. `sheet`: the tabs do not all fit; one button with the current tab
 * opens a bottom sheet of all of them. A row never scrolls or clips: a tab cut at the edge reads as
 * a cut word ("AI conne…"). `null`: not measured yet (first paint), drawn as the sheet on a phone
 * and the row elsewhere, so a phone never shows a clipped row before it is measured.
 */
export type TabsFit = 'row' | 'sheet' | null;

/** Measures a row of tabs (`list`) in its room (`wrap`) and says how to draw it. */
export function useTabsFit(wrap: React.RefObject<HTMLElement | null>, list: React.RefObject<HTMLElement | null>): TabsFit {
  const [fit, setFit] = React.useState<TabsFit>(null);
  React.useLayoutEffect(() => {
    const box = wrap.current;
    const row = list.current;
    if (!box || !row) return;
    const measure = () => setFit(row.scrollWidth <= box.clientWidth + 1 ? 'row' : 'sheet');
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(row);
    measure();
    return () => observer.disconnect();
  }, [wrap, list]);
  return fit;
}

/** Classes that hide the measured row while the sheet button stands in for it (it keeps measuring). */
export function rowHidden(fit: TabsFit) {
  return cn(
    fit === 'sheet' && 'invisible absolute inset-x-0 top-0 h-0 overflow-hidden',
    fit === null && 'max-sm:invisible max-sm:absolute max-sm:inset-x-0 max-sm:top-0 max-sm:h-0 max-sm:overflow-hidden',
  );
}

/* ---------- The section picker: the current section, and a sheet of all of them ---------- */

export interface SectionPickerItem {
  /** The section's name, as shown (an icon, its words, a badge). */
  label: React.ReactNode;
  /** Its plain words, for the button's accessible name. */
  text: string;
  icon?: React.ReactNode;
  /** A count beside the name, already localized. */
  count?: React.ReactNode;
  current?: boolean;
  /** A link to the section; without one, `onPick` gets the item's index. */
  href?: string;
}

/**
 * On a phone, a page's sections (or a list's saved views) as one frosted button that shows the
 * current one; it opens a bottom sheet listing them all with their counts, the current one checked.
 * The sheet is a dialog named for the sections: focus moves into it and back to the button.
 */
export function SectionPicker({
  label,
  items,
  onPick,
  className,
}: {
  /** What the sections are ("Course", "Settings parts"): the sheet's title. */
  label: string;
  items: SectionPickerItem[];
  onPick?: (index: number) => void;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  // The sheet opens on the current section, so arrow-free Tab and Enter work from where one stands.
  const chosen = React.useRef<HTMLElement | null>(null);
  const current = items.find((item) => item.current) ?? items[0];
  const row = (item: SectionPickerItem, index: number) => {
    const body = (
      <>
        {item.icon ? <span aria-hidden className="flex shrink-0 text-fg-3 [&_svg]:size-4">{item.icon}</span> : null}
        <span className="flex min-w-0 flex-1 items-center gap-2 truncate [&_svg]:size-4 [&_svg]:shrink-0">{item.label}</span>
        {item.count !== undefined ? (
          <span className="num min-w-6 shrink-0 rounded-full bg-surface-3 px-2 py-0.5 text-center text-xs font-semibold text-fg-2 group-data-current/pick:bg-brand-soft group-data-current/pick:text-on-brand-soft">
            {item.count}
          </span>
        ) : null}
        <Check aria-hidden className={cn('size-4 shrink-0 text-brand', !item.current && 'invisible')} />
      </>
    );
    const classes = cn(
      'group/pick flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-start text-base font-medium text-fg-2 outline-none transition-colors duration-(--motion-fast)',
      'hover:bg-surface-2 hover:text-fg focus-visible:ring-2 focus-visible:ring-ring data-current:bg-surface-2 data-current:text-fg',
    );
    return (
      <li key={index}>
        {item.href ? (
          <UiLink
            ref={item.current ? (el: HTMLAnchorElement | null) => void (chosen.current = el) : undefined}
            href={item.href}
            aria-current={item.current ? 'page' : undefined} data-current={item.current || undefined} onClick={() => setOpen(false)} className={classes}>
            {body}
          </UiLink>
        ) : (
          <button
            ref={item.current ? (el) => void (chosen.current = el) : undefined}
            type="button"
            aria-current={item.current ? 'true' : undefined}
            data-current={item.current || undefined}
            onClick={() => {
              setOpen(false);
              onPick?.(index);
            }}
            className={classes}
          >
            {body}
          </button>
        )}
      </li>
    );
  };
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        data-slot="section-picker"
        className={cn(
          'flex h-10 w-full min-w-0 items-center gap-2 rounded-full bg-surface-2/80 px-4 text-sm font-semibold text-fg ring-1 ring-line backdrop-blur-md outline-none',
          'transition-colors duration-(--motion-fast) hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11',
          className,
        )}
      >
        {/* The name is the visible text with what it picks in front, so it reads "Views: Everyone 14". */}
        <span className="sr-only">{label}: </span>
        {current?.icon ? <span aria-hidden className="flex shrink-0 text-fg-2 [&_svg]:size-4">{current.icon}</span> : null}
        <span className="flex min-w-0 flex-1 items-center gap-2 truncate text-start [&_svg]:size-4 [&_svg]:shrink-0">{current?.label ?? label}</span>
        {current?.count !== undefined ? (
          <span className="num min-w-5 shrink-0 rounded-full bg-brand-soft px-1.5 text-center text-xs font-semibold text-on-brand-soft">{current.count}</span>
        ) : null}
        <ChevronDown aria-hidden className="size-4 shrink-0 text-fg-3" />
      </SheetTrigger>
      <SheetContent side="bottom" title={label} initialFocus={chosen}>
        <ul className="flex flex-col gap-0.5">{items.map(row)}</ul>
      </SheetContent>
    </Sheet>
  );
}
