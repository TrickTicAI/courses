'use client';

import * as React from 'react';
import { Field as FieldPrimitive } from '@base-ui/react/field';
import { Eye, Info, Search } from 'lucide-react';
import { cn } from '../lib/utils';
import { UiLink } from '../lib/link';
import { format, useUiStrings } from '../lib/strings';
import { Popover, PopoverContent, PopoverTrigger } from './overlay';
import { SectionPicker, rowHidden, useTabsFit } from './section-picker';

/* ---------- ⓘ: an explanation one click away ---------- */

/** A small ⓘ that opens one or two sentences about the thing beside it. */
export function InfoTip({ about, children, className }: { about: string; children: React.ReactNode; className?: string }) {
  const t = useUiStrings();
  return (
    <Popover>
      <PopoverTrigger
        aria-label={format(t.surfaces.moreAbout, { title: about })}
        className={cn(
          'inline-flex size-6 shrink-0 items-center justify-center rounded-full text-fg-3 outline-none transition-colors duration-(--motion-fast)',
          'hover:bg-surface-2 hover:text-fg focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4',
          className,
        )}
      >
        <Info aria-hidden />
      </PopoverTrigger>
      <PopoverContent className="w-72 text-sm text-fg-2">{children}</PopoverContent>
    </Popover>
  );
}

/* ---------- Panel ---------- */

/**
 * A card with its 3D picture, title, ⓘ and action on one
 * line, then its content. One per object or task, never nested.
 */
export function Panel({
  art,
  icon,
  title,
  info,
  count,
  action,
  toolbar,
  footer,
  flush,
  level = 2,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<'section'>, 'title'> & {
  art?: string;
  /** A lucide icon instead of the 3D picture, for a quiet part of a working page. */
  icon?: React.ReactNode;
  title?: React.ReactNode;
  /** One or two sentences behind the title's ⓘ. */
  info?: React.ReactNode;
  /** A localized count beside the title, as a quiet chip. */
  count?: React.ReactNode;
  action?: React.ReactNode;
  /** A line under the title for the list's search, views and filters. */
  toolbar?: React.ReactNode;
  /** The form's foot: a hairline, then its buttons at the end (leaving first, the main one last). */
  footer?: React.ReactNode;
  /** The content runs to the card's edges (a table or a list of rows); the title keeps its padding. */
  flush?: boolean;
  level?: 2 | 3;
}) {
  const id = React.useId();
  const Heading = level === 2 ? 'h2' : 'h3';
  const pad = flush ? 'px-5' : '';
  return (
    <section
      data-slot="panel"
      aria-labelledby={title ? id : undefined}
      className={cn('flex min-w-0 flex-col rounded-lg bg-surface shadow-card', flush ? 'gap-0 overflow-clip' : 'gap-5 p-5', className)}
      {...props}
    >
      {title ? (
        <div data-slot="panel-head" className={cn('flex min-h-9 flex-wrap items-center gap-x-3 gap-y-2', flush && 'px-5 pt-4 pb-3')}>
          {art ? <img src={art} alt="" aria-hidden className="size-9 shrink-0 object-contain" /> : null}
          {!art && icon ? <span aria-hidden className="flex size-5 shrink-0 items-center justify-center text-fg-2 [&_svg]:size-5">{icon}</span> : null}
          <Heading id={id} className="min-w-0 text-md font-semibold text-fg">
            {title}
          </Heading>
          {count !== undefined && count !== null ? (
            <span className="num rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-fg-2">{count}</span>
          ) : null}
          {info && typeof title === 'string' ? <InfoTip about={title}>{info}</InfoTip> : null}
          {action ? <div className="ms-auto flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
        </div>
      ) : null}
      {toolbar ? <div data-slot="panel-toolbar" className={cn('flex flex-wrap items-center gap-2', pad, flush && 'pb-3')}>{toolbar}</div> : null}
      {flush ? <div data-slot="panel-body" className="min-w-0 border-t border-line">{children}</div> : children}
      {footer ? (
        <div
          data-slot="panel-footer"
          className={cn('flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-2/50 px-5 py-3', flush ? '' : '-mx-5 -mb-5 mt-auto rounded-b-lg')}
        >
          {footer}
        </div>
      ) : null}
    </section>
  );
}

/* ---------- Layout helpers for working pages ---------- */

/**
 * Count cards in rows that stay full: two across (compact tiles on a phone), then up to four. The
 * tracks may shrink below their content (`minmax(0,1fr)`), so a long detail line truncates inside
 * its tile instead of pushing the row past the screen; a lone last tile on a phone takes the row.
 */
export function StatRow({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="stat-row"
      className={cn('grid grid-cols-2 gap-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 xl:grid-cols-4', className)}
      {...props}
    />
  );
}

/** A form's fields two across on a wide card, one on a phone. A field that needs the room spans both (`sm:col-span-2`). */
export function FieldGrid({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="field-grid" className={cn('grid gap-x-5 gap-y-4 sm:grid-cols-2', className)} {...props} />;
}

/**
 * The page's work beside a narrower column (a live preview, a record's facts, a summary). The side
 * column stays in view while the work scrolls on a wide screen and follows the work on a smaller one.
 */
export function PageColumns({
  aside,
  asideLabel,
  wide,
  className,
  children,
}: {
  aside: React.ReactNode;
  asideLabel?: string;
  /** A wider side column (a preview of a phone page). */
  wide?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  // Measured on the page's own width, not the window's: beside the owner's side menu a laptop
  // screen leaves too little room for two columns, and the work would be squeezed to a sliver.
  return (
    <div className="@container">
      <div
        data-slot="page-columns"
        className={cn(
          'grid items-start gap-5',
          wide ? '@5xl:grid-cols-[minmax(0,1fr)_26rem]' : '@4xl:grid-cols-[minmax(0,1fr)_20rem] @6xl:grid-cols-[minmax(0,1fr)_22rem]',
          className,
        )}
      >
        <div className="flex min-w-0 flex-col gap-5">{children}</div>
        <aside aria-label={asideLabel} className={cn('flex min-w-0 flex-col gap-5', wide ? '@5xl:sticky @5xl:top-6' : '@4xl:sticky @4xl:top-6')}>
          {aside}
        </aside>
      </div>
    </div>
  );
}

/* ---------- Choice card: one of a few equal providers or ways ---------- */

/**
 * One of a few equal choices (a payment provider, a storage service): its mark, name, one line,
 * its state at the end of the title line, and its actions at the foot. The recommended one carries
 * a quiet chip; a connected one carries the success badge. Lay them side by side in a grid.
 */
export function ChoiceCard({
  mark,
  title,
  line,
  state,
  recommended,
  selected,
  footer,
  className,
  children,
}: {
  /** The service's own mark or a 3D picture (an image URL), or any node. */
  mark?: React.ReactNode;
  title: React.ReactNode;
  line?: React.ReactNode;
  /** A Badge at the title line's end: connected, test mode, not connected. */
  state?: React.ReactNode;
  /** A localized "recommended" chip. */
  recommended?: React.ReactNode;
  selected?: boolean;
  footer?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  const id = React.useId();
  return (
    <section
      data-slot="choice-card"
      aria-labelledby={id}
      className={cn('flex min-w-0 flex-col gap-4 rounded-lg bg-surface p-5 shadow-card', selected && 'ring-2 ring-brand', className)}
    >
      <div className="flex items-start gap-3">
        {mark ? (
          <span aria-hidden className="flex size-11 shrink-0 items-center justify-center [&>img]:max-h-11 [&>img]:max-w-11 [&>img]:object-contain">
            {typeof mark === 'string' ? <img src={mark} alt="" /> : mark}
          </span>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={id} className="min-w-0 text-card-title font-semibold break-words text-fg">{title}</h3>
            {recommended ? <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-on-brand-soft">{recommended}</span> : null}
            {state ? <span className="ms-auto">{state}</span> : null}
          </div>
          {line ? <p className="text-sm break-words text-fg-2">{line}</p> : null}
        </div>
      </div>
      {children}
      {footer ? <div className="mt-auto flex flex-wrap items-center gap-2">{footer}</div> : null}
    </section>
  );
}

/* ---------- Setting rows: label and ⓘ at the start, the control at the end ---------- */

export function SettingRows({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="setting-rows" className={cn('flex flex-col divide-y divide-line border-y border-line', className)} {...props} />;
}

const rowGrid = 'grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-x-3 gap-y-2 py-3.5 sm:gap-x-6 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]';

/**
 * One setting: its label (with an optional ⓘ and a quiet line) and its control. The label
 * is wired to the control inside. For a group of choices (radios, tiles), pass `group`.
 */
export function SettingRow({
  label,
  info,
  hint,
  group,
  invalid,
  className,
  children,
}: {
  label: string;
  info?: React.ReactNode;
  /** A quiet line under the label, only when it adds something the label does not say. */
  hint?: React.ReactNode;
  /** The control is a group (radio cards, a list of options) rather than one field. */
  group?: boolean;
  invalid?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const id = React.useId();
  const head = (labelNode: React.ReactNode) => (
    <div className="flex min-w-0 flex-col gap-0.5 self-start sm:pt-2">
      <div className="flex items-center gap-1.5">
        {labelNode}
        {info ? <InfoTip about={label}>{info}</InfoTip> : null}
      </div>
      {hint ? <p className="text-sm text-fg-3">{hint}</p> : null}
    </div>
  );
  if (group)
    return (
      <div role="group" aria-labelledby={id} data-slot="setting-row" className={cn(rowGrid, className)}>
        {head(
          <span id={id} className="text-sm font-medium text-fg">
            {label}
          </span>,
        )}
        <div className="min-w-0">{children}</div>
      </div>
    );
  return (
    <FieldPrimitive.Root data-slot="setting-row" invalid={invalid} className={cn('group/field', rowGrid, className)}>
      {head(<FieldPrimitive.Label className="text-sm font-medium text-fg">{label}</FieldPrimitive.Label>)}
      <div className="flex min-w-0 flex-col gap-1.5">{children}</div>
    </FieldPrimitive.Root>
  );
}

/* ---------- Tiles: an option with its picture and its state ---------- */

export type TileTone = 'on' | 'off' | 'warn';
const dot: Record<TileTone, string> = { on: 'bg-success', off: 'bg-line-strong', warn: 'bg-warning' };

/**
 * A tile: a 3D picture, a title and one line with a state dot. It opens its part of the
 * page (a link, or a button). The chosen tile has the brand's ring.
 */
export function OptionTile({
  art,
  title,
  status,
  tone = 'off',
  selected,
  href,
  onClick,
  className,
}: {
  art?: string;
  title: React.ReactNode;
  status?: React.ReactNode;
  tone?: TileTone;
  selected?: boolean;
  href?: string;
  onClick?: () => void;
  className?: string;
}) {
  const body = (
    <>
      {art ? <img src={art} alt="" aria-hidden className="size-11 object-contain" /> : null}
      <span className="mt-auto flex flex-col gap-1">
        <span className="text-card-title font-semibold text-fg">{title}</span>
        {status ? (
          <span className="flex items-center gap-1.5 text-sm text-fg-2">
            <span aria-hidden className={cn('size-2 shrink-0 rounded-full', dot[tone])} />
            {status}
          </span>
        ) : null}
      </span>
    </>
  );
  const classes = cn(
    'flex flex-col items-start gap-3 rounded-lg bg-surface p-4 text-start shadow-card outline-none transition-[box-shadow,background-color] duration-(--motion-fast)',
    'hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring',
    selected && 'ring-2 ring-brand',
    className,
  );
  return href ? (
    <UiLink href={href} aria-current={selected ? 'page' : undefined} data-slot="option-tile" className={classes}>
      {body}
    </UiLink>
  ) : (
    <button type="button" aria-pressed={selected} onClick={onClick} data-slot="option-tile" className={classes}>
      {body}
    </button>
  );
}

/** Tiles in rows that stay full: two, then three or four across as the width allows. */
export function TileGrid({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="tile-grid" className={cn('grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-4', className)} {...props} />;
}

/* ---------- Area tabs ---------- */

export interface AreaTab {
  label: string;
  href: string;
  icon?: React.ReactNode;
  current?: boolean;
}

/**
 * Links to the sections of a page, in a frosted capsule. When they do not all fit whole (a phone, a
 * long language), they become one button with the current section that opens a bottom sheet of them
 * all: a row never scrolls or clips.
 */
export function AreaTabs({ label, items, className }: { label: string; items: AreaTab[]; className?: string }) {
  const nav = React.useRef<HTMLElement>(null);
  const row = React.useRef<HTMLUListElement>(null);
  const fit = useTabsFit(nav, row);
  return (
    <nav ref={nav} aria-label={label} data-slot="area-tabs" className={cn('relative min-w-0 max-w-full', className)}>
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
                'inline-flex h-8 items-center gap-2 rounded-full px-3 text-sm font-semibold whitespace-nowrap text-fg-2 outline-none transition-colors duration-(--motion-fast)',
                'hover:text-fg focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4',
                'aria-[current=page]:bg-surface aria-[current=page]:text-fg aria-[current=page]:shadow-control',
              )}
            >
              {item.icon}
              {item.label}
            </UiLink>
          </li>
        ))}
      </ul>
      {fit === 'sheet' || fit === null ? (
        <div className={cn('flex', fit === null && 'sm:hidden')}>
          <SectionPicker label={label} items={items.map((item) => ({ label: item.label, text: item.label, icon: item.icon, current: item.current, href: item.href }))} />
        </div>
      ) : null}
    </nav>
  );
}

/* ---------- Page bar: a working page's title on the canvas ---------- */

/**
 * A working page's title on the canvas, as every owner and learner page starts: the title, ⓘ,
 * one line of meta and the page's actions at the end. In the owner's frame it spans the work area
 * (the gutters of `Container size="wide"`); elsewhere it keeps the page width of `Container`, so
 * the title lines up with the content under it.
 */
export function PageBar({
  title,
  info,
  count,
  meta,
  actions,
  level = 1,
  className,
}: {
  title: string;
  info?: React.ReactNode;
  /** A localized count shown beside the title. */
  count?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  /** 1 for the page's own title (one per page); 2 when it shows inside another page. */
  level?: 1 | 2;
  className?: string;
}) {
  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <header data-slot="page-bar" className={cn('mx-auto w-full max-w-(--work-max) px-4 pt-4 sm:px-10 sm:pt-6', className)}>
      <div data-slot="heading-row" className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div data-slot="heading-copy" className="flex min-w-40 flex-1 flex-col gap-1 max-sm:basis-full">
          <span className="flex items-center gap-1.5">
            <Heading className="text-xl font-bold tracking-tight text-fg sm:text-2xl">{title}</Heading>
            {info ? <InfoTip about={title}>{info}</InfoTip> : null}
            {count ? <span className="text-sm text-fg-3">{count}</span> : null}
          </span>
          {meta ? <span className="text-base text-fg-3">{meta}</span> : null}
        </div>
        {actions ? <div data-slot="heading-actions" className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}

/** A working page's body under its title: the whole width, the same gutters. */
export function PageBody({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="page-body" className={cn('mx-auto flex w-full max-w-(--work-max) flex-col gap-5 px-4 py-5 sm:px-10', className)} {...props} />;
}

/* ---------- Workbench: the list beside the open object ---------- */

/**
 * A page that manages like objects: the list on frosted glass, the open one on a paper
 * sheet beside it, and optionally its preview on the photo. On a phone they stack.
 */
export function Workbench({
  list,
  stage,
  className,
  children,
}: {
  list: React.ReactNode;
  stage?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      data-slot="workbench"
      className={cn(
        'grid items-start gap-2 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]',
        stage && '2xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)_minmax(0,22rem)]',
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-4 rounded-lg bg-surface p-3 shadow-card lg:sticky lg:top-20">{list}</div>
      <div className="min-w-0 rounded-lg bg-surface p-5 shadow-card">{children}</div>
      {stage ? <div className="hidden min-w-0 2xl:block">{stage}</div> : null}
    </div>
  );
}

/** A titled group of rows in a Workbench list, with its count. */
export function WorkGroup({ title, count, children }: { title: React.ReactNode; count?: number; children: React.ReactNode }) {
  const id = React.useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-1">
      <h2 id={id} className="flex items-center gap-2 px-2.5 text-xs font-medium text-fg-3">
        {title}
        {count !== undefined ? <span className="num">{count}</span> : null}
      </h2>
      <ul className="flex flex-col gap-0.5">{children}</ul>
    </section>
  );
}

/** One object in a Workbench list: its picture or avatar, name, one line and its state at the end. */
export function WorkRow({
  lead,
  title,
  line,
  end,
  current,
  href,
  onClick,
}: {
  lead?: React.ReactNode;
  title: React.ReactNode;
  line?: React.ReactNode;
  end?: React.ReactNode;
  current?: boolean;
  href?: string;
  onClick?: () => void;
}) {
  const classes = cn(
    'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-start outline-none transition-colors duration-(--motion-fast)',
    'hover:bg-surface/55 focus-visible:ring-2 focus-visible:ring-ring',
    current && 'bg-surface shadow-control ring-1 ring-line hover:bg-surface',
  );
  const body = (
    <>
      {lead ? <span className="shrink-0">{lead}</span> : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-base font-medium break-words text-fg">{title}</span>
        {line ? <span className="text-sm break-words text-fg-3">{line}</span> : null}
      </span>
      {end ? <span className="shrink-0">{end}</span> : null}
    </>
  );
  return (
    <li>
      {href ? (
        <UiLink href={href} aria-current={current ? 'page' : undefined} className={classes}>
          {body}
        </UiLink>
      ) : (
        <button type="button" aria-pressed={current} onClick={onClick} className={classes}>
          {body}
        </button>
      )}
    </li>
  );
}

/* ---------- Search pill ---------- */

/** The rounded search on its own white field; filters and choices sit after it on the same line. */
export function FindPill({
  label,
  value,
  onValueChange,
  placeholder,
  className,
  children,
}: {
  label?: string;
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const t = useUiStrings();
  return (
    <div data-slot="find-pill" className={cn('flex w-full flex-wrap items-center gap-2', className)}>
      <div className="relative min-w-0 flex-1 sm:max-w-sm">
        <Search aria-hidden className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-fg-3" />
        <input
          type="search"
          aria-label={label ?? t.surfaces.search}
          placeholder={placeholder ?? label ?? t.surfaces.search}
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          className="h-9 w-full rounded-md border border-line-field bg-field ps-10 pe-4 text-base text-fg outline-none placeholder:text-fg-3 focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11"
        />
      </div>
      {children}
    </div>
  );
}

/* ---------- The preview, standing on the photo ---------- */

/**
 * What the visitor will see: a quiet tray with a small "how it looks" header at its top start, and
 * the preview inside it. The tray's top lines up with the work beside it; the preview is decorative,
 * so pass it `aria-hidden` (or `inert`) where it repeats controls.
 */
export function Stage({ label, className, children }: { label?: string; className?: string; children: React.ReactNode }) {
  const t = useUiStrings();
  return (
    <div data-slot="stage" className={cn('flex min-w-0 flex-col items-center gap-3 rounded-lg bg-surface-2/60 p-3 pt-2.5 ring-1 ring-line', className)}>
      <span data-slot="stage-label" className="flex items-center gap-1.5 self-stretch px-1 text-sm font-medium text-fg-2">
        <Eye aria-hidden className="size-4 shrink-0 text-fg-3" />
        {label ?? t.surfaces.preview}
      </span>
      {children}
    </div>
  );
}

/* ---------- Facts: a record's label and value pairs ---------- */

/** A record's facts: the label at the start, its value after it, one even rhythm. Empty values are left out. */
export function FactList({ items, className }: { items: { label: string; value: React.ReactNode }[]; className?: string }) {
  return (
    <dl data-slot="fact-list" className={cn('grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-x-6 gap-y-2.5 text-base', className)}>
      {items
        .filter((item) => item.value !== null && item.value !== undefined && item.value !== '')
        .map((item) => (
          <React.Fragment key={item.label}>
            <dt className="text-fg-3">{item.label}</dt>
            <dd className="min-w-0 break-words text-fg">{item.value}</dd>
          </React.Fragment>
        ))}
    </dl>
  );
}
