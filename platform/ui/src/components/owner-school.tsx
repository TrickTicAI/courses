'use client';

import * as React from 'react';
import { Check, Minus } from 'lucide-react';
import { UiLink } from '../lib/link';
import { cn } from '../lib/utils';
import { format, useUiStrings } from '../lib/strings';
import { BrandMark, SkipLink, type SchoolBrand } from '../frame/parts';
import type { WizardStep } from '../frame/wizard-shell';

const markerStyle = {
  current: 'bg-school text-on-school ring-4 ring-school/20',
  done: 'bg-success-soft text-success',
  skipped: 'border border-dashed border-line-strong bg-surface text-fg-2',
  upcoming: 'bg-surface-2 text-fg-2',
};

function Marker({ step, index, here, className }: { step: WizardStep; index: number; here: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'num relative z-10 grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold transition-colors duration-(--motion-fast)',
        markerStyle[here ? 'current' : (step.state ?? 'upcoming')],
        className,
      )}
    >
      {!here && step.state === 'done' ? <Check className="size-4" strokeWidth={3} /> : !here && step.state === 'skipped' ? <Minus className="size-4" /> : index + 1}
    </span>
  );
}

/** A small burst of the school's colours behind the last step's picture (still when motion is reduced). */
function Celebration() {
  // Along the band's edges and its far end, clear of the title and its line.
  const dots = [
    'start-[2%] top-[10%] size-2.5 bg-school',
    'start-[12%] bottom-[8%] size-2 bg-warning max-sm:hidden',
    'end-[30%] top-[14%] size-1.5 bg-success',
    'end-[8%] top-[18%] size-3 bg-school/40',
    'end-[18%] bottom-[16%] size-2 bg-school max-sm:hidden',
    'end-[24%] top-[44%] size-1.5 bg-warning max-sm:hidden',
    'end-[4%] bottom-[22%] size-2 bg-success max-sm:hidden',
  ];
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {dots.map((dot, i) => (
        <span
          key={i}
          className={cn(
            'absolute rounded-full motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-50 motion-safe:duration-700 motion-safe:fill-mode-both',
            dot,
          )}
          style={{ animationDelay: `${150 + i * 90}ms` }}
        />
      ))}
    </span>
  );
}

/**
 * The first-run setup: the numbered steps beside one wide step card on a computer, a compact row of
 * numbered steps over the card on a phone. Each step opens with its own 3D picture on a soft band of
 * the school's colour; the last step can celebrate. Steps that can be revisited are links.
 */
export function SetupWizard({
  brand,
  steps,
  current,
  title,
  status,
  description,
  art,
  footer,
  children,
  corner,
  stepsLabel,
  celebrate,
}: {
  brand: SchoolBrand;
  steps: WizardStep[];
  current: number;
  title: React.ReactNode;
  status?: React.ReactNode;
  description?: React.ReactNode;
  /** The step's 3D picture (an image URL) or its own mark. */
  art?: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
  corner?: React.ReactNode;
  stepsLabel?: string;
  celebrate?: boolean;
}) {
  const t = useUiStrings();
  const progress = format(t.steps.progress, { current: current + 1, total: steps.length });
  const item = (step: WizardStep, index: number, compact: boolean) => {
    const here = index === current;
    const body = compact ? (
      <>
        <Marker step={step} index={index} here={here} className="size-7 text-xs" />
        <span className="sr-only">{step.title}</span>
      </>
    ) : (
      <>
        <Marker step={step} index={index} here={here} />
        <span className="min-w-0">
          <span className={cn('block text-sm font-semibold', here ? 'text-fg' : 'text-fg-2')}>{step.title}</span>
          {step.hint ? <span className="block truncate text-xs text-fg-3">{step.hint}</span> : null}
        </span>
      </>
    );
    const row = compact
      ? 'flex rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring'
      : 'flex items-center gap-3 rounded-md px-2 py-2 outline-none aria-[current=step]:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring';
    return step.href && !here ? (
      <UiLink href={step.href} className={cn(row, !compact && 'hover:bg-surface-2')}>
        {body}
      </UiLink>
    ) : (
      <div aria-current={here ? 'step' : undefined} className={row}>
        {body}
      </div>
    );
  };
  const picture =
    typeof art === 'string' ? (
      <img src={art} alt="" className="size-14 shrink-0 object-contain motion-safe:animate-float sm:size-24" />
    ) : art ? (
      <span aria-hidden className="grid size-14 shrink-0 place-items-center sm:size-24">
        {art}
      </span>
    ) : null;
  return (
    <div data-slot="wizard" className="min-h-dvh bg-canvas text-fg">
      <SkipLink />
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-10">
          <BrandMark brand={brand} />
          {corner}
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto grid max-w-7xl items-start gap-4 lg:items-stretch px-4 py-5 outline-none sm:px-10 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-6 lg:py-8"
      >
        <nav aria-label={stepsLabel ?? progress}>
          {/* Phone and tablet: the numbers in one row, joined by a line, each done step a link. */}
          <ol className="relative flex items-center justify-between lg:hidden">
            <span aria-hidden className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-line" />
            {steps.map((step, index) => (
              <li key={step.key} className="relative">
                {item(step, index, true)}
              </li>
            ))}
          </ol>
          <div className="hidden rounded-lg bg-surface p-3 shadow-card lg:sticky lg:top-6 lg:block">
            {stepsLabel ? <p className="px-2 pt-1 pb-2 text-xs font-semibold tracking-wide text-fg-3 uppercase">{stepsLabel}</p> : null}
            <ol className="relative flex flex-col gap-1">
              <span aria-hidden className="absolute start-6 top-5 bottom-5 w-0.5 -translate-x-1/2 rounded-full bg-line rtl:translate-x-1/2" />
              {steps.map((step, index) => (
                <li key={step.key} className="relative">
                  {item(step, index, false)}
                </li>
              ))}
            </ol>
          </div>
        </nav>
        <section className="flex min-w-0 flex-col overflow-clip rounded-lg bg-surface shadow-card">
          <div key={current} className="relative flex flex-col items-start gap-3 border-b border-line bg-school/10 px-5 py-5 sm:flex-row sm:items-center sm:gap-6 sm:px-8 sm:py-6">
            {celebrate ? <Celebration /> : null}
            <span className="relative motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-90 motion-safe:duration-500">{picture}</span>
            <div className="relative min-w-0 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-500">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-xl leading-tight font-semibold tracking-tight sm:text-2xl">{title}</h1>
                {status}
              </div>
              {description ? <p className="mt-1 max-w-prose text-sm leading-relaxed text-fg-2">{description}</p> : null}
            </div>
          </div>
          <div className="flex-1 p-5 sm:p-8">{children}</div>
          <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8">
            {footer}
          </div>
        </section>
      </main>
    </div>
  );
}
