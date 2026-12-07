'use client';

import * as React from 'react';
import { Check, ChevronDown, Minus } from 'lucide-react';
import { UiLink } from '../lib/link';
import { cn } from '../lib/utils';
import { format, useUiStrings } from '../lib/strings';
import { BrandMark, SkipLink, type SchoolBrand } from './parts';

export interface WizardStep {
  key: string;
  title: string;
  /** One line under the step's title in the rail. */
  hint?: string;
  state?: 'current' | 'done' | 'skipped' | 'upcoming';
  /** Opens the step; the current step and steps that cannot be revisited have none. */
  href?: string;
}

const markerStyle = {
  current: 'bg-fg text-surface',
  done: 'bg-success-soft text-success',
  skipped: 'border border-dashed border-line-strong text-fg-2',
  upcoming: 'bg-surface-2 text-fg-2',
};

/**
 * The desktop step list collapses to a labelled progress bar on smaller screens, with the same
 * list behind a "Review steps" disclosure under it.
 */
export function WizardLayout({
  brand,
  steps,
  current,
  title,
  status,
  description,
  art,
  footer,
  children,
  aside,
  corner,
  stepsLabel,
}: {
  brand: SchoolBrand;
  steps: WizardStep[];
  current: number;
  title: React.ReactNode;
  status?: React.ReactNode;
  description?: React.ReactNode;
  art?: string;
  footer: React.ReactNode;
  children: React.ReactNode;
  aside?: React.ReactNode;
  corner?: React.ReactNode;
  stepsLabel?: string;
}) {
  const t = useUiStrings();
  const progress = format(t.steps.progress, { current: current + 1, total: steps.length });
  const meter = (
    <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-surface-3">
      <div className="h-full rounded-full bg-fg" style={{ width: `${((current + 1) / steps.length) * 100}%` }} />
    </div>
  );
  const list = (className: string) => (
    <ol aria-label={stepsLabel ?? progress} className={className}>
      {steps.map((step, index) => {
        const here = index === current;
        const body = (
          <>
            <span aria-hidden className={cn(
              'num grid size-8 shrink-0 place-items-center rounded-md text-sm font-semibold',
              markerStyle[here ? 'current' : step.state ?? 'upcoming'],
            )}>
              {step.state === 'done' ? <Check className="size-4" /> : step.state === 'skipped' ? <Minus className="size-4" /> : index + 1}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{step.title}</span>
              {step.hint ? <span className="block text-xs text-fg-2">{step.hint}</span> : null}
            </span>
          </>
        );
        const row = 'flex items-center gap-3 rounded-md px-3 py-2 aria-[current=step]:bg-surface-2';
        return (
          <li key={step.key}>
            {step.href && !here ? (
              <UiLink href={step.href} className={cn(row, 'outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring')}>
                {body}
              </UiLink>
            ) : (
              <div aria-current={here ? 'step' : undefined} className={row}>{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
  return (
    <div data-slot="wizard" className="min-h-dvh bg-canvas text-fg">
      <SkipLink />
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-10">
          <BrandMark brand={brand} />
          {corner}
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto grid max-w-6xl items-start gap-4 px-4 py-5 outline-none sm:px-10 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-6 lg:py-8">
        <div className="lg:sticky lg:top-6 lg:rounded-lg lg:bg-surface lg:shadow-card">
          <div className="flex flex-col gap-2 lg:px-5 lg:pt-5 lg:pb-3">
            <div className="flex items-baseline justify-between gap-3">
              {stepsLabel ? <span className="text-sm font-semibold">{stepsLabel}</span> : null}
              <span className="num text-xs font-medium text-fg-2">{progress}</span>
            </div>
            {meter}
          </div>
          <details className="group/steps mt-2 rounded-md border border-line bg-surface lg:hidden">
            <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 rounded-md px-3 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
              {t.steps.review}
              <ChevronDown aria-hidden className="size-4 shrink-0 text-fg-2 group-open/steps:rotate-180" />
            </summary>
            {list('p-1.5 pt-0')}
          </details>
          {list('hidden p-2 pt-0 lg:block')}
        </div>
        <section className="min-w-0 rounded-lg bg-surface shadow-card">
          <div className="flex items-center gap-4 border-b border-line p-5 sm:p-6">
            {art ? <img src={art} alt="" className="size-12 shrink-0 object-contain sm:size-16" /> : null}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-xl leading-tight font-semibold tracking-tight sm:text-2xl">{title}</h1>
                {status}
              </div>
              {description ? <p className="mt-1 max-w-prose text-sm leading-relaxed text-fg-2">{description}</p> : null}
            </div>
          </div>
          <div className="p-5 sm:p-6">
            {children}
            {aside ? <div className="mt-5">{aside}</div> : null}
          </div>
          <div className="sticky bottom-0 z-10 flex items-center justify-between gap-2 rounded-b-lg border-t border-line bg-surface px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
            {footer}
          </div>
        </section>
      </main>
    </div>
  );
}
