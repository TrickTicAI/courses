import * as React from 'react';
import { cn } from '../lib/utils';

// No hooks and no 'use client': a page that only shows an error should not ship the frames.

/* ---------- Error and not found ---------- */

/**
 * A page that says something went wrong: picture, a short title, one line and
 * one way on, as one centred column.
 */
export function StatusPage({
  art,
  code,
  title,
  description,
  action,
  secondary,
  inFrame,
  className,
}: {
  art?: string;
  code?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  action: React.ReactNode;
  secondary?: React.ReactNode;
  /** Inside a frame that already has the page's `main`. */
  inFrame?: boolean;
  className?: string;
}) {
  const Root = inFrame ? 'div' : 'main';
  return (
    <Root
      id={inFrame ? undefined : 'main'}
      tabIndex={inFrame ? undefined : -1}
      data-slot="status-page"
      className={cn('flex flex-1 items-center justify-center bg-canvas px-4', inFrame ? 'min-h-[50dvh] py-12' : 'min-h-[70dvh] py-12', className)}
    >
      <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-lg bg-surface p-6 text-center shadow-card sm:p-9">
        {art ? <img src={art} alt="" aria-hidden loading="lazy" className="mb-1 size-16 rounded-lg bg-brand-wash p-2 object-contain" /> : null}
        {code ? <p className="num rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-fg-2">{code}</p> : null}
        <h1 className="text-xl font-semibold tracking-tight text-balance text-fg">{title}</h1>
        {description ? <p className="max-w-sm text-base leading-relaxed text-fg-2">{description}</p> : null}
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          {action}
          {secondary}
        </div>
      </div>
    </Root>
  );
}

export function NotFoundPage(props: Omit<React.ComponentProps<typeof StatusPage>, 'code'> & { code?: string }) {
  return <StatusPage code="404" {...props} />;
}

export function ErrorPage(props: React.ComponentProps<typeof StatusPage>) {
  return <StatusPage {...props} />;
}
