'use client';

import * as React from 'react';
import { cn } from '../lib/utils';

/* ---------- Timeline: what happened to a record, in order ---------- */

export type TimelineTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export interface TimelineItem {
  id: string;
  title: React.ReactNode;
  /** When it happened, already formatted (or a <time>). */
  at?: React.ReactNode;
  /** One quiet line under the title. */
  detail?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: TimelineTone;
}

const toneRing: Record<TimelineTone, string> = {
  neutral: 'bg-surface-2 text-fg-2',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
};

/** A record's history on a rail: each step's icon in its status colour, its title, a line and its time. */
export function Timeline({ items, label, className }: { items: TimelineItem[]; label: string; className?: string }) {
  return (
    <ol aria-label={label} data-slot="timeline" className={cn('flex flex-col', className)}>
      {items.map((item, index) => (
        <li key={item.id} className="relative flex gap-3 pb-5 last:pb-0">
          {index < items.length - 1 ? <span aria-hidden className="absolute start-4 top-9 bottom-1 w-px -translate-x-1/2 bg-line rtl:translate-x-1/2" /> : null}
          <span aria-hidden className={cn('relative flex size-8 shrink-0 items-center justify-center rounded-full [&_svg]:size-4', toneRing[item.tone ?? 'neutral'])}>
            {item.icon ?? <span className="size-2 rounded-full bg-current" />}
          </span>
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5 pt-1.5">
            <span className="min-w-0 text-base font-medium text-fg">{item.title}</span>
            {item.at ? <span className="ms-auto shrink-0 text-sm text-fg-3 max-sm:hidden">{item.at}</span> : null}
            {item.detail || item.at ? (
              <span className="basis-full text-sm text-fg-3">
                {item.detail}
                {item.at ? (
                  <span className="sm:hidden">
                    {item.detail ? ' · ' : null}
                    {item.at}
                  </span>
                ) : null}
              </span>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ---------- Labelled bars: shares of a whole, each with its name and value ---------- */

export interface BarItem {
  key: string;
  label: React.ReactNode;
  /** The value as shown (money, a count, a share). */
  value: React.ReactNode;
  /** 0–1: the bar's length against the longest. */
  share: number;
  /** A quiet line under the label. */
  detail?: React.ReactNode;
  tone?: 'brand' | 'neutral' | 'warning' | 'danger';
}

const barTone = { brand: 'bg-brand', neutral: 'bg-line-strong', warning: 'bg-warning', danger: 'bg-danger' } as const;

/** Labelled horizontal bars: the name and its value on one line, the bar under them. Reads as a ranking. */
export function LabelledBars({ items, label, className }: { items: BarItem[]; label: string; className?: string }) {
  return (
    <ul aria-label={label} data-slot="labelled-bars" className={cn('flex flex-col gap-4', className)}>
      {items.map((item) => (
        <li key={item.key} className="flex flex-col gap-1.5">
          <div className="flex items-baseline gap-3">
            <span className="min-w-0 flex-1 text-base break-words text-fg">{item.label}</span>
            <span className="num shrink-0 text-base font-semibold text-fg">{item.value}</span>
          </div>
          <div aria-hidden className="h-2 overflow-clip rounded-full bg-surface-3">
            <div className={cn('h-full rounded-full', barTone[item.tone ?? 'brand'])} style={{ width: `${Math.max(item.share > 0 ? 2 : 0, Math.min(1, item.share) * 100)}%` }} />
          </div>
          {item.detail ? <span className="text-sm text-fg-3">{item.detail}</span> : null}
        </li>
      ))}
    </ul>
  );
}
