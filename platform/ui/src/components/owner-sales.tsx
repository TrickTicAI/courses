'use client';

import * as React from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '../lib/utils';
import { UiLink } from '../lib/link';
import { toast } from './toast';

/* ---------- Summary bar: a list's states as one bar sized by count ---------- */

export type SummaryTone = 'success' | 'info' | 'warning' | 'danger' | 'neutral';

export interface SummarySegment {
  key: string;
  label: string;
  /** The raw count: it sizes the segment. */
  count: number;
  /** The count as shown (localized). */
  display?: string;
  /** A quiet line under the label, such as the money in this state. */
  detail?: React.ReactNode;
  href: string;
  tone: SummaryTone;
  current?: boolean;
}

const fill: Record<SummaryTone, string> = {
  success: 'bg-success',
  info: 'bg-info',
  warning: 'bg-warning',
  danger: 'bg-danger',
  neutral: 'bg-line-strong',
};

/**
 * A list's states as one bar, each part as long as its share, with a legend of links under it that
 * filter the list (all first). It replaces a strip of count cards above a list: one look tells how
 * the list splits, and the legend is the list's saved views.
 */
export function SummaryBar({
  label,
  all,
  segments,
  bar = true,
  className,
}: {
  label: string;
  /** Without the bar: the legend alone, as a list's views (chips that wrap on a phone). */
  bar?: boolean;
  /** The "everything" view: its label, count and link. */
  all: { label: string; display: string; href: string; current?: boolean };
  segments: SummarySegment[];
  className?: string;
}) {
  const total = segments.reduce((sum, s) => sum + s.count, 0);
  const shown = segments.filter((s) => s.count > 0);
  return (
    <nav aria-label={label} data-slot="summary-bar" className={cn('flex min-w-0 flex-col gap-3', className)}>
      {bar ? <div aria-hidden className="flex h-2.5 w-full gap-0.5 overflow-clip rounded-full bg-surface-3">
        {total
          ? shown.map((s) => (
              <span
                key={s.key}
                className={cn('h-full first:rounded-s-full last:rounded-e-full', fill[s.tone])}
                style={{ flexGrow: s.count, flexBasis: 0, minWidth: '0.5rem' }}
              />
            ))
          : null}
      </div> : null}
      <ul className="flex flex-wrap items-stretch gap-1.5">
        {[{ key: '__all', ...all, tone: undefined as SummaryTone | undefined, detail: undefined as React.ReactNode }, ...segments.filter((s) => s.count > 0 || s.current)].map(
          (item) => (
            <li key={item.key} className="min-w-0">
              <UiLink
                href={item.href}
                aria-current={item.current ? 'page' : undefined}
                className={cn(
                  'flex h-full min-w-0 items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-fg-2 outline-none ring-1 ring-transparent ring-inset transition-colors duration-(--motion-fast)',
                  'hover:bg-surface-2 hover:text-fg focus-visible:ring-2 focus-visible:ring-ring',
                  'aria-[current=page]:bg-surface-2 aria-[current=page]:text-fg aria-[current=page]:ring-line',
                )}
              >
                {item.tone ? <span aria-hidden className={cn('size-2.5 shrink-0 rounded-full', fill[item.tone])} /> : null}
                <span className="font-medium whitespace-nowrap">{item.label}</span>
                <span className="num font-semibold text-fg">{item.display}</span>
                {item.detail ? <span className="text-fg-3 whitespace-nowrap max-sm:hidden">{item.detail}</span> : null}
              </UiLink>
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}

/* ---------- A value to copy: an ID, a code, an address ---------- */

/**
 * A value people copy (an order ID, a coupon code): on one line, left to right, cut with an ellipsis
 * when it is longer than its room, with a copy button at its end that confirms with a toast.
 */
export function CopyValue({
  value,
  copyLabel,
  copied,
  mono = true,
  className,
  valueClassName,
}: {
  value: string;
  /** The button's accessible name, such as "Copy order ID". */
  copyLabel: string;
  /** The toast after copying. */
  copied: string;
  mono?: boolean;
  className?: string;
  valueClassName?: string;
}) {
  const [done, setDone] = React.useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      toast.success(copied);
      window.setTimeout(() => setDone(false), 1600);
    } catch {
      /* The browser refused the clipboard: the value stays selectable. */
    }
  }
  return (
    <span data-slot="copy-value" className={cn('inline-flex max-w-full min-w-0 items-center gap-1', className)}>
      <bdi dir="ltr" title={value} className={cn('ltr-run min-w-0 truncate', mono && 'font-mono text-sm', valueClassName)}>
        {value}
      </bdi>
      <button
        type="button"
        onClick={copy}
        aria-label={copyLabel}
        className={cn(
          'inline-flex size-7 shrink-0 items-center justify-center rounded-sm text-fg-3 outline-none transition-colors duration-(--motion-fast)',
          'hover:bg-surface-2 hover:text-fg focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-9 [&_svg]:size-4',
        )}
      >
        {done ? <Check aria-hidden className="text-success" /> : <Copy aria-hidden />}
      </button>
    </span>
  );
}
