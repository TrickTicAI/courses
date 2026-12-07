import * as React from 'react';
import { cn } from '../lib/utils';

/**
 * The page's title line: one h1, an optional line of meta, the actions at the
 * end (at most one primary), and the crumb above it. On a phone the actions
 * stay on the title's line when they fit and wrap under it when they don't.
 */
export function PageHeader({
  title,
  count,
  meta,
  actions,
  crumb,
  below,
  className,
  level = 1,
  icon,
}: {
  /** 1 for a page's own header (one per page); 2 when it heads a part of a page. */
  level?: 1 | 2;
  title: React.ReactNode;
  /** A small icon tile before the title, as the public site's pages head themselves. */
  icon?: React.ReactNode;
  /** A localized count shown beside the title. */
  count?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  crumb?: React.ReactNode;
  below?: React.ReactNode;
  className?: string;
}) {
  const heading = React.createElement(
    level === 1 ? 'h1' : 'h2',
    { className: cn('text-xl font-bold tracking-tight text-fg sm:text-2xl', icon && 'flex items-center gap-3') },
    icon ? (
      <>
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-md bg-surface text-brand-text shadow-card [&_svg]:size-5">
          {icon}
        </span>
        <span className="min-w-0">{title}</span>
      </>
    ) : (
      title
    ),
  );
  return (
    <header data-slot="page-header" className={cn('flex flex-col gap-4', className)}>
      {crumb}
      <div data-slot="heading-row" className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div data-slot="heading-copy" className="flex min-w-40 flex-1 flex-col gap-1 max-sm:basis-full">
          {count ? (
            <div className="flex flex-wrap items-baseline gap-x-2">
              {heading}
              <span className="text-sm text-fg-3">{count}</span>
            </div>
          ) : heading}
          {meta ? <p className="text-base text-fg-3">{meta}</p> : null}
        </div>
        {actions ? <div data-slot="heading-actions" className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {below}
    </header>
  );
}

/**
 * A titled part of a page: icon and title on one line, a description under it
 * at full width, the part's own action at the end of the title line. No box.
 */
export function Section({
  title,
  icon,
  description,
  action,
  count,
  level = 2,
  prominent = false,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<'section'>, 'title'> & {
  title: React.ReactNode;
  icon?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  count?: React.ReactNode;
  level?: 2 | 3;
  /** A main part of a public page (home's courses): the heading ranks above the cards' titles. */
  prominent?: boolean;
}) {
  const id = React.useId();
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <section aria-labelledby={id} data-slot="section" className={cn('flex flex-col gap-4', className)} {...props}>
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2.5">
          {icon ? <span className="flex shrink-0 text-fg-3 [&_svg]:size-5">{icon}</span> : null}
          <Heading id={id} className={cn('min-w-0 font-semibold text-fg', level === 3 ? 'text-card-title' : prominent ? 'text-xl tracking-tight' : 'text-md')}>
            {title}
            {count !== undefined ? <span className="num ms-2 font-normal text-fg-3">{count}</span> : null}
          </Heading>
          {action ? <div className="ms-auto flex shrink-0 items-center gap-2">{action}</div> : null}
        </div>
        {description ? <p className="text-base text-fg-2">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** The page's width and gutters. `wide` fills the screen (admin); `prose` keeps reading width. */
export function Container({
  className,
  size = 'page',
  ...props
}: React.ComponentProps<'div'> & { size?: 'page' | 'wide' | 'prose' }) {
  return (
    <div
      data-slot="container"
      className={cn(
        'mx-auto w-full px-4 sm:px-10',
        size === 'page' && 'max-w-page',
        size === 'prose' && 'max-w-prose',
        className,
      )}
      {...props}
    />
  );
}

/** Rich text (lesson bodies, descriptions): editor or Markdown output goes inside. */
export function Prose({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="prose" className={cn('prose-content', className)} {...props} />;
}

export function Separator({ className, ...props }: React.ComponentProps<'hr'>) {
  return <hr className={cn('border-0 border-t border-line', className)} {...props} />;
}

/** Text that must keep its own direction inside Hebrew: phones, e-mails, codes, file names. */
export function Ltr({ className, ...props }: React.ComponentProps<'bdi'>) {
  return <bdi dir="ltr" className={cn('ltr-run', className)} {...props} />;
}
