'use client';

import * as React from 'react';
import { Progress as ProgressPrimitive } from '@base-ui/react/progress';
import { cva, type VariantProps } from 'class-variance-authority';
import { Check, CircleAlert, CircleCheck, Info, TriangleAlert, LoaderCircle } from 'lucide-react';
import { cn } from '../lib/utils';
import { useUiStrings } from '../lib/strings';

/* ---------- Badge ---------- */

export const badgeVariants = cva(
  'inline-flex min-h-5 shrink-0 items-center gap-1.5 rounded-full px-2 text-meta font-semibold whitespace-nowrap [&_svg]:size-3',
  {
    variants: {
      tone: {
        neutral: 'bg-surface-2 text-fg-2',
        brand: 'bg-brand-soft text-on-brand-soft',
        success: 'bg-success-soft text-success',
        warning: 'bg-warning-soft text-warning',
        danger: 'bg-danger-soft text-danger',
        info: 'bg-info-soft text-info',
        outline: 'text-fg-2 ring-1 ring-line-strong ring-inset',
      },
      dot: { true: "before:size-1.5 before:rounded-full before:bg-current before:content-['']" },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export function Badge({ className, tone, dot, ...props }: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ tone, dot }), className)} {...props} />;
}

/* ---------- Alert: a lasting state inside the part it is about ---------- */

const alertIcons = { info: Info, success: CircleCheck, warning: TriangleAlert, danger: CircleAlert } as const;

export function Alert({
  tone = 'info',
  title,
  action,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<'div'>, 'title'> & {
  tone?: keyof typeof alertIcons;
  title: React.ReactNode;
  action?: React.ReactNode;
}) {
  const Icon = alertIcons[tone];
  return (
    <div
      data-slot="alert"
      role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-lg p-4',
        tone === 'info' && 'bg-brand-wash ring-1 ring-brand-soft ring-inset',
        tone === 'success' && 'bg-success-soft',
        tone === 'warning' && 'bg-warning-soft',
        tone === 'danger' && 'bg-danger-soft',
        className,
      )}
      {...props}
    >
      <Icon
        aria-hidden
        className={cn(
          'mt-0.5 size-5 shrink-0',
          tone === 'info' && 'text-brand-text',
          tone === 'success' && 'text-success',
          tone === 'warning' && 'text-warning',
          tone === 'danger' && 'text-danger',
        )}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-base font-medium text-fg">{title}</p>
        {children ? <div className="text-sm text-fg-2">{children}</div> : null}
        {action ? <div className="pt-2">{action}</div> : null}
      </div>
    </div>
  );
}

/* ---------- Progress ---------- */

export function Progress({
  className,
  label,
  showValue = false,
  size = 'md',
  tone = 'brand',
  ...props
}: ProgressPrimitive.Root.Props & {
  label?: React.ReactNode;
  showValue?: boolean;
  size?: 'sm' | 'md';
  /** What the fill means: on its way (brand), finished (success), waiting on something (warning). */
  tone?: 'brand' | 'success' | 'warning';
}) {
  return (
    <ProgressPrimitive.Root data-slot="progress" className={cn('flex flex-col gap-1.5', className)} {...props}>
      {label || showValue ? (
        <div className="flex items-baseline justify-between gap-3 text-sm">
          {label ? <ProgressPrimitive.Label className="font-medium text-fg">{label}</ProgressPrimitive.Label> : <span />}
          {showValue ? <ProgressPrimitive.Value className="num text-fg-3" /> : null}
        </div>
      ) : null}
      <ProgressPrimitive.Track className={cn('overflow-hidden rounded-full bg-surface-3', size === 'sm' ? 'h-1' : 'h-2')}>
        <ProgressPrimitive.Indicator
          className={cn(
            'block rounded-full transition-[width] duration-(--motion-slow) ease-out',
            tone === 'success' ? 'bg-success' : tone === 'warning' ? 'bg-warning' : 'bg-brand',
          )}
        />
      </ProgressPrimitive.Track>
    </ProgressPrimitive.Root>
  );
}

/** A progress ring for a course card or a header: the number in the middle. */
export function ProgressRing({ value, label, size = 56 }: { value: number; label: string; size?: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <div role="img" aria-label={label} className="relative inline-grid place-items-center" style={{ inlineSize: size, blockSize: size }}>
      <svg viewBox="0 0 50 50" className="absolute inset-0 -rotate-90 rtl:scale-y-[-1]" aria-hidden>
        <circle cx="25" cy="25" r={r} fill="none" strokeWidth="5" className="stroke-surface-3" />
        <circle
          cx="25"
          cy="25"
          r={r}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          className="stroke-brand transition-[stroke-dashoffset] duration-(--motion-slow)"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(100, Math.max(0, value)) / 100)}
        />
      </svg>
      {/* A small finished ring shows a tick: "100%" does not fit inside it. */}
      {value >= 100 && size < 52 ? (
        <Check aria-hidden className="relative size-4 text-brand-text" strokeWidth={3} />
      ) : (
        <span className={cn('num relative font-semibold text-fg', size < 52 ? 'text-xs' : 'text-sm')}>{Math.round(value)}%</span>
      )}
    </div>
  );
}

/* ---------- Skeleton and spinner ---------- */

export function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="skeleton" aria-hidden className={cn('animate-pulse rounded-sm bg-surface-2', className)} {...props} />;
}

export function Spinner({ className, label }: { className?: string; label?: string }) {
  const t = useUiStrings();
  return <LoaderCircle role="status" aria-label={label ?? t.loading} className={cn('size-4 animate-spin text-fg-3', className)} />;
}

/* ---------- Empty state: picture, title, line, one action, centred ---------- */

export function EmptyState({
  art,
  icon,
  title,
  description,
  action,
  className,
  size = 'md',
  headingLevel = 3,
}: {
  /** The title's heading level: 1 when the empty state is the whole page. */
  headingLevel?: 1 | 2 | 3;
  art?: string;
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div
      data-slot="empty-state"
      className={cn('mx-auto flex max-w-md flex-col items-center gap-2 px-6 text-center text-balance', size === 'md' ? 'py-8' : 'py-6', className)}
    >
      {art ? (
        <img src={art} alt="" aria-hidden className={cn('object-contain', size === 'md' ? 'mb-1 size-16' : 'size-12')} />
      ) : icon ? (
        <span aria-hidden className="mb-1 grid size-12 place-items-center rounded-lg bg-surface-2 text-fg-3 [&_svg]:size-6">
          {icon}
        </span>
      ) : null}
      {React.createElement(`h${headingLevel}`, { className: cn('font-semibold text-fg', size === 'md' ? 'text-md' : 'text-card-title') }, title)}
      {description ? <p className="text-base text-fg-2">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
