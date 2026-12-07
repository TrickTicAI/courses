'use client';

import * as React from 'react';
import { Avatar as AvatarPrimitive } from '@base-ui/react/avatar';
import { useRender } from '@base-ui/react/use-render';
import { mergeProps } from '@base-ui/react/merge-props';
import { ChevronLeft, ChevronRight, MoreHorizontal } from 'lucide-react';
import { cn } from '../lib/utils';
import { format, useUiStrings } from '../lib/strings';
import { buttonVariants } from './button';
import { useLinkElement } from '../lib/link';

/* ---------- Avatar: neutral, initials when there is no photo ---------- */

export function Avatar({
  src,
  name,
  size = 'md',
  className,
  decorative,
}: {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  /** Inside a button or beside the name: hidden from screen readers. */
  decorative?: boolean;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      aria-hidden={decorative || undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-3 font-medium text-fg-2 select-none',
        size === 'sm' && 'size-7 text-xs',
        size === 'md' && 'size-9 text-sm',
        size === 'lg' && 'size-14 text-lg',
        className,
      )}
    >
      {src ? <AvatarPrimitive.Image src={src} alt={decorative ? '' : name} className="size-full object-cover" /> : null}
      {decorative ? (
        // Drawn as generated content, so the initials never compete with the button's own name.
        <AvatarPrimitive.Fallback data-initials={initials} className="before:content-[attr(data-initials)]" />
      ) : (
        <AvatarPrimitive.Fallback aria-label={src ? undefined : name} role={src ? undefined : 'img'}>
          {initials}
        </AvatarPrimitive.Fallback>
      )}
    </AvatarPrimitive.Root>
  );
}

/**
 * A few people's faces, overlapping, then how many more: a group's face in its row. Decorative
 * (say the count in words beside it). The faces overlap only by their empty edge (a sliver plus
 * the canvas ring), so every face's initials stay whole.
 */
export function AvatarStack({ names, max = 3, className }: { names: string[]; max?: number; className?: string }) {
  if (!names.length) return null;
  const shown = names.slice(0, max);
  const more = names.length - shown.length;
  const face = '-ms-0.5 ring-2 ring-surface first:ms-0';
  return (
    <span aria-hidden data-slot="avatar-stack" className={cn('flex shrink-0 items-center', className)}>
      {shown.map((name, i) => (
        <Avatar key={i} name={name} size="sm" decorative className={face} />
      ))}
      {more > 0 ? (
        <span className={cn('num grid size-7 place-items-center rounded-full bg-surface-3 text-xs font-medium text-fg-2', face)}>
          <bdi dir="ltr">+{more}</bdi>
        </span>
      ) : null}
    </span>
  );
}

/* ---------- Breadcrumb ---------- */

export interface Crumb {
  label: React.ReactNode;
  href?: string;
}

/** The path to the current page. `renderLink` passes the app's localized Link. */
export function Breadcrumb({
  items,
  renderLink,
  className,
}: {
  items: Crumb[];
  renderLink?: (href: string) => React.ReactElement;
  className?: string;
}) {
  const t = useUiStrings();
  const appLink = useLinkElement();
  renderLink ??= appLink;
  return (
    <nav aria-label={t.breadcrumb} className={cn('min-w-0', className)}>
      <ol className="flex flex-wrap items-center gap-1 text-xs text-fg-3">
        {items.map((crumb, i) => {
          const last = i === items.length - 1;
          return (
            <li key={i} className="inline-flex min-w-0 items-center gap-1">
              {last || !crumb.href ? (
                <span aria-current={last ? 'page' : undefined} className={cn('truncate', last && 'font-semibold text-fg-2')}>
                  {crumb.label}
                </span>
              ) : (
                <CrumbLink href={crumb.href} render={renderLink?.(crumb.href)}>
                  {crumb.label}
                </CrumbLink>
              )}
              {!last ? <ChevronRight aria-hidden className="icon-dir size-3 shrink-0" /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function CrumbLink({ render, ...props }: useRender.ComponentProps<'a'>) {
  return useRender({
    defaultTagName: 'a',
    render,
    props: mergeProps<'a'>({ className: 'truncate rounded-xs px-0.5 py-1 underline-offset-4 outline-none hover:text-fg hover:underline focus-visible:ring-2 focus-visible:ring-ring' }, props),
  });
}

/* ---------- Pagination ---------- */

function pageList(page: number, count: number): (number | 'gap')[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const set = new Set([1, count, page - 1, page, page + 1].filter((p) => p >= 1 && p <= count));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1]! > 1) out.push('gap');
    out.push(p);
  });
  return out;
}

/**
 * Pages of a list. Each page is a link (`hrefFor`) so it works without
 * JavaScript and keeps the address; on a phone only previous / next and
 * "page N of M" show.
 */
export function Pagination({
  page,
  count,
  hrefFor,
  renderLink,
  className,
}: {
  page: number;
  count: number;
  hrefFor: (page: number) => string;
  renderLink?: (href: string) => React.ReactElement;
  className?: string;
}) {
  const t = useUiStrings();
  const appLink = useLinkElement();
  renderLink ??= appLink;
  const link = (target: number, children: React.ReactNode, extra: React.ComponentProps<'a'> = {}) => (
    <PageLink href={hrefFor(target)} render={renderLink?.(hrefFor(target))} {...extra}>
      {children}
    </PageLink>
  );
  const disabled = 'pointer-events-none opacity-40';
  return (
    <nav aria-label={t.pagination} className={cn('flex items-center justify-between gap-2 sm:justify-center', className)}>
      {page > 1 ? (
        link(page - 1, <><ChevronLeft aria-hidden className="icon-dir" /><span>{t.previous}</span></>, {
          className: cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'ps-2.5'),
          rel: 'prev',
        })
      ) : (
        <span aria-disabled className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'ps-2.5', disabled)}>
          <ChevronLeft aria-hidden className="icon-dir" />
          <span>{t.previous}</span>
        </span>
      )}
      <ul className="hidden items-center gap-1 sm:flex">
        {pageList(page, count).map((p, i) =>
          p === 'gap' ? (
            <li key={`gap-${i}`} aria-hidden className="flex size-8 items-center justify-center text-fg-3">
              <MoreHorizontal className="size-4" />
            </li>
          ) : (
            <li key={p}>
              {link(p, <span className="num">{p}</span>, {
                'aria-current': p === page ? 'page' : undefined,
                'aria-label': format(t.page, { page: p }),
                className: cn(
                  'flex size-8 items-center justify-center rounded-full text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  p === page ? 'bg-brand text-on-brand' : 'text-fg-2 hover:bg-surface-2 hover:text-fg',
                ),
              })}
            </li>
          ),
        )}
      </ul>
      <span className="num text-sm text-fg-3 sm:hidden">{format(t.pageOf, { page, count })}</span>
      {page < count ? (
        link(page + 1, <><span>{t.next}</span><ChevronRight aria-hidden className="icon-dir" /></>, {
          className: cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'pe-2.5'),
          rel: 'next',
        })
      ) : (
        <span aria-disabled className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'pe-2.5', disabled)}>
          <span>{t.next}</span>
          <ChevronRight aria-hidden className="icon-dir" />
        </span>
      )}
    </nav>
  );
}

function PageLink({ render, ...props }: useRender.ComponentProps<'a'>) {
  return useRender({ defaultTagName: 'a', render, props: mergeProps<'a'>({}, props) });
}
