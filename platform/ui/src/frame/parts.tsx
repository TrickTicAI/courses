'use client';

import * as React from 'react';
import { ChevronDown, Ellipsis, Menu as MenuIcon } from 'lucide-react';
import { cn } from '../lib/utils';
import { UiLink } from '../lib/link';
import { useUiStrings } from '../lib/strings';
import { Button } from '../components/button';
import { Sheet, SheetContent, SheetTrigger } from '../components/overlay';

export interface NavItem {
  label: string;
  /** Used by the phone's bottom tabs instead of `label` when given. */
  short?: string;
  href: string;
  icon?: React.ReactNode;
  current?: boolean;
  /** A count beside the label (new items); it must say what it counts in `label`. */
  count?: number;
}

export interface NavGroup {
  label?: string;
  items: NavItem[];
  /** The group's least-used places behind one row that opens in place; it starts open while one of them is current. */
  more?: { label: string; icon?: React.ReactNode; items: NavItem[] };
}

export interface SchoolBrand {
  name: string;
  href: string;
  /** The school's logo image; a mark with its first letter otherwise. */
  logo?: string;
}

/** The school's mark and name: the creator's brand, never ours. */
export function BrandMark({ brand, compact, className }: { brand: SchoolBrand; compact?: boolean; className?: string }) {
  return (
    <UiLink
      href={brand.href}
      className={cn('flex min-w-0 items-center gap-2 rounded-md text-fg outline-none focus-visible:ring-2 focus-visible:ring-ring', className)}
    >
      {brand.logo ? (
        <img src={brand.logo} alt="" className="size-8 shrink-0 rounded-md object-contain" />
      ) : (
        <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-md bg-school text-base font-semibold text-on-school">
          {brand.name.trim().charAt(0)}
        </span>
      )}
      <span className={cn('truncate text-md font-semibold tracking-tight', compact && 'sr-only')}>{brand.name}</span>
    </UiLink>
  );
}

export { SkipLink } from './skip-link';

const linkStyle = (variant: 'pill' | 'underline') =>
  cn(
    'inline-flex h-9 items-center gap-2 whitespace-nowrap text-sm font-semibold text-fg-2 outline-none transition-colors hover:text-fg focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4 [&_svg]:shrink-0',
    variant === 'pill'
      ? 'rounded-full px-3 hover:bg-surface-2 aria-[current=page]:bg-surface aria-[current=page]:text-fg aria-[current=page]:shadow-control data-[current]:bg-surface data-[current]:text-fg data-[current]:shadow-control'
      : 'rounded-md px-2 hover:bg-surface-2 aria-[current=page]:bg-brand-soft aria-[current=page]:text-on-brand-soft data-[current]:bg-brand-soft data-[current]:text-on-brand-soft',
  );

/**
 * A "More" disclosure: a button that shows a short list of links under (or above) it, the
 * navigation pattern for a few extra places. Escape, a click outside or following a link closes it.
 */
function useDisclosure<T extends HTMLElement>() {
  const [open, setOpen] = React.useState(false);
  const root = React.useRef<T>(null);
  const button = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return { open, setOpen, root, button, id: React.useId() };
}

const moreLink = cn(
  'flex min-h-10 items-center rounded-md px-3 text-base text-fg-2 outline-none hover:bg-surface-2 hover:text-fg',
  'focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-brand-soft aria-[current=page]:font-semibold aria-[current=page]:text-brand-text',
);

/**
 * How many of a row's links fit its width, leaving room for a "More" button when some do not.
 * A hidden copy of the row is measured, so the count follows the words in every language.
 */
function useFitting(count: number) {
  const box = React.useRef<HTMLDivElement>(null);
  const ruler = React.useRef<HTMLUListElement>(null);
  const [fit, setFit] = React.useState(count);
  React.useLayoutEffect(() => {
    const el = box.current;
    const row = ruler.current;
    if (!el || !row) return;
    const measure = () => {
      const items = [...row.children] as HTMLElement[];
      const more = items.pop()?.offsetWidth ?? 0;
      const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
      const widths = items.map((item) => item.offsetWidth);
      const room = el.clientWidth;
      const total = widths.reduce((sum, w, i) => sum + w + (i ? gap : 0), 0);
      if (total <= room) return setFit(widths.length);
      let used = more;
      let n = 0;
      while (n < widths.length && used + gap + widths[n]! <= room) used += gap + widths[n++]!;
      setFit(n);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(row);
    return () => observer.disconnect();
  }, [count]);
  return { box, ruler, fit };
}

/**
 * Header links include each place’s icon. When space runs out, the trailing places move into More.
 */
export function NavLinks({
  items,
  className,
  variant = 'pill',
  wrap,
}: {
  items: NavItem[];
  className?: string;
  variant?: 'pill' | 'underline';
  /** A few short links that wrap onto a second line instead of folding into "More". */
  wrap?: boolean;
}) {
  const t = useUiStrings();
  const { box, ruler, fit } = useFitting(items.length);
  const more = useDisclosure<HTMLDivElement>();
  const gap = variant === 'pill' ? 'gap-1' : 'gap-1 lg:gap-2';
  // Places keep their order on every page; when the current one is behind "More", "More" is
  // marked as current and the place is marked inside its menu.
  const shown = wrap ? items : items.slice(0, fit);
  const rest = wrap ? [] : items.slice(fit);
  const link = (item: NavItem) => (
    <UiLink href={item.href} aria-current={item.current ? 'page' : undefined} className={linkStyle(variant)}>
      {item.icon}
      {item.label}
    </UiLink>
  );
  return (
    <div ref={box} className={cn('relative min-w-0', variant === 'underline' && 'h-full', className)}>
      <div aria-hidden className="invisible absolute inset-x-0 h-0 overflow-hidden">
        <ul ref={ruler} className={cn('flex w-max [&>li]:shrink-0', gap)}>
          {items.map((item) => (
            <li key={item.href} className={linkStyle(variant)}>
              {item.icon}
              {item.label}
            </li>
          ))}
          <li className={linkStyle(variant)}>{t.more}<ChevronDown /></li>
        </ul>
      </div>
      <ul className={cn('flex items-center', wrap && 'flex-wrap', variant === 'pill' ? gap : ['h-full', gap])}>
        {shown.map((item) => (
          <li key={item.href} className={variant === 'underline' ? 'flex h-full items-center' : undefined}>
            {link(item)}
          </li>
        ))}
        {rest.length ? (
          <li className={variant === 'underline' ? 'flex h-full items-center' : undefined}>
            <div ref={more.root} className={cn('relative', variant === 'underline' && 'flex h-full items-center')}>
              <button
                ref={more.button}
                type="button"
                aria-expanded={more.open}
                aria-controls={more.id}
                data-current={rest.some((item) => item.current) ? '' : undefined}
                onClick={() => more.setOpen(!more.open)}
                className={cn(linkStyle(variant), 'cursor-pointer')}
              >
                {t.more}
                <ChevronDown aria-hidden className={cn('block! size-4 transition-transform', more.open && 'rotate-180')} />
              </button>
              <ul
                id={more.id}
                hidden={!more.open}
                className="absolute end-0 top-full z-50 mt-1 flex min-w-48 flex-col gap-0.5 rounded-lg bg-raised p-1 shadow-float ring-1 ring-line"
              >
                {rest.map((item) => (
                  <li key={item.href}>
                    <UiLink href={item.href} aria-current={item.current ? 'page' : undefined} onClick={() => more.setOpen(false)} className={moreLink}>
                      {item.label}
                    </UiLink>
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ) : null}
      </ul>
    </div>
  );
}

const navRow = (dense?: boolean) =>
  cn(
    'flex w-full items-center text-start text-fg-2 transition-colors duration-(--motion-fast) outline-none pointer-coarse:min-h-11',
    dense
      ? 'h-7 gap-2.5 rounded-sm px-2.5 text-base font-medium hover:bg-on-media/4 aria-[current=page]:bg-on-media/8 dark:aria-[current=page]:bg-on-media/6 aria-[current=page]:text-fg'
      : 'h-10 gap-3 rounded-md px-3 text-base hover:bg-surface-2 aria-[current=page]:bg-brand-soft aria-[current=page]:font-medium aria-[current=page]:text-on-brand-soft',
    'hover:text-fg focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4.5 [&_svg]:shrink-0',
  );

function NavRows({ id, items, dense, onNavigate, className }: { id?: string; items: NavItem[]; dense?: boolean; onNavigate?: () => void; className?: string }) {
  return (
    <ul id={id} className={cn('flex flex-col', dense ? 'gap-px' : 'gap-0.5', className)}>
      {items.map((item) => (
        <li key={item.href}>
          <UiLink href={item.href} onClick={onNavigate} aria-current={item.current ? 'page' : undefined} className={navRow(dense)}>
            {item.icon}
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            {item.count ? <span className="num rounded-full bg-brand-soft px-2 text-xs font-medium text-on-brand-soft">{item.count}</span> : null}
          </UiLink>
        </li>
      ))}
    </ul>
  );
}

/** A row that shows a group's least-used places under it, indented. */
function NavMore({ more, dense, onNavigate }: { more: NonNullable<NavGroup['more']>; dense?: boolean; onNavigate?: () => void }) {
  const holdsCurrent = more.items.some((item) => item.current);
  const [open, setOpen] = React.useState(holdsCurrent);
  const id = React.useId();
  // Arriving at one of its places opens it, so the selected row is never hidden.
  React.useEffect(() => {
    if (holdsCurrent) setOpen(true);
  }, [holdsCurrent]);
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
        className={cn(navRow(dense), 'cursor-pointer')}
      >
        {more.icon}
        <span className="min-w-0 flex-1 truncate">{more.label}</span>
        <ChevronDown aria-hidden className={cn('size-3.5! text-fg-3 transition-transform duration-(--motion-fast)', open && 'rotate-180')} />
      </button>
      <NavRows
        id={id}
        items={more.items}
        dense={dense}
        onNavigate={onNavigate}
        className={cn('ms-4.5 border-s border-line ps-1.5', dense ? 'mt-px' : 'mt-0.5', !open && 'hidden')}
      />
    </>
  );
}

/** Links in a column (side navigation, a phone's menu sheet). */
export function NavList({
  groups,
  className,
  onNavigate,
  dense,
}: {
  groups: NavGroup[];
  className?: string;
  onNavigate?: () => void;
  /** Shorter rows and headings for a long side navigation on a computer. */
  dense?: boolean;
}) {
  const list = React.useRef<HTMLDivElement>(null);
  const currentHref = groups.flatMap((group) => [...group.items, ...(group.more?.items ?? [])]).find((item) => item.current)?.href;
  // A long list keeps the current place in view, also when it sits below the fold. The scroll
  // container's scroll padding keeps it clear of the fades at its edges.
  React.useEffect(() => {
    list.current?.querySelector('[aria-current=page]')?.scrollIntoView({ block: 'nearest' });
  }, [currentHref]);
  return (
    <div ref={list} className={cn('flex flex-col', dense ? 'gap-2' : 'gap-5', className)}>
      {groups.map((group, gi) => (
        <div key={gi} className="flex flex-col">
          {group.label ? <p className={cn('font-medium text-fg-3', dense ? 'px-2.5 pb-1 text-meta' : 'px-3 pb-2 text-xs')}>{group.label}</p> : null}
          <NavRows items={group.items} dense={dense} onNavigate={onNavigate} />
          {group.more?.items.length ? (
            <div className={cn('flex flex-col', dense ? 'mt-px' : 'mt-0.5')}>
              <NavMore more={group.more} dense={dense} onNavigate={onNavigate} />
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/**
 * A phone's bottom tabs: the main places, each an icon over its word. The
 * page leaves room for it (`pb-(--tabbar-h)` on the shell).
 */
/**
 * The phone's bottom bar. It holds five places at most: with more, the first four stay and the
 * rest open above the bar from a "More" tab, which is marked as current when it holds the current place.
 */
export function TabBar({ items, label, className }: { items: NavItem[]; label: string; className?: string }) {
  const t = useUiStrings();
  const more = useDisclosure<HTMLLIElement>();
  const shown = items.length > 5 ? items.slice(0, 4) : items;
  const rest = items.length > 5 ? items.slice(4) : [];
  const tab = cn(
    'flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-0.5 text-meta font-medium text-fg-3 outline-none',
    'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-[current=page]:font-semibold aria-[current=page]:text-brand-text data-[current]:font-semibold data-[current]:text-brand-text',
    '[&_svg]:size-[1.375rem] [&_svg]:shrink-0',
  );
  return (
    <nav
      aria-label={label}
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden',
        className,
      )}
    >
      <ul className="mx-auto flex h-(--tabbar-h) max-w-lg items-stretch px-1.5">
        {shown.map((item) => (
          <li key={item.href} className="flex min-w-0 flex-1">
            <UiLink href={item.href} aria-current={item.current ? 'page' : undefined} className={tab}>
              {item.icon}
              <span className="line-clamp-2 w-full text-center leading-tight tracking-tight">{item.short ?? item.label}</span>
            </UiLink>
          </li>
        ))}
        {rest.length ? (
          <li ref={more.root} className="flex min-w-0 flex-1">
            <button
              ref={more.button}
              type="button"
              aria-expanded={more.open}
              aria-controls={more.id}
              data-current={rest.some((item) => item.current) ? '' : undefined}
              onClick={() => more.setOpen(!more.open)}
              className={cn(tab, 'cursor-pointer')}
            >
              <Ellipsis aria-hidden />
              <span className="line-clamp-2 w-full text-center leading-tight tracking-tight">{t.more}</span>
            </button>
            <ul
              id={more.id}
              hidden={!more.open}
              className="absolute inset-x-2 bottom-full mb-2 flex flex-col gap-0.5 rounded-lg bg-raised p-1.5 shadow-float ring-1 ring-line"
            >
              {rest.map((item) => (
                <li key={item.href}>
                  <UiLink
                    href={item.href}
                    aria-current={item.current ? 'page' : undefined}
                    onClick={() => more.setOpen(false)}
                    className={cn(moreLink, 'min-h-11 gap-3 [&_svg]:size-5 [&_svg]:text-fg-3')}
                  >
                    {item.icon}
                    {item.label}
                  </UiLink>
                </li>
              ))}
            </ul>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}

/** The menu button that opens a navigation sheet on a phone. */
export function MenuSheet({
  title,
  children,
  side = 'start',
  className,
}: {
  title: string;
  children: (close: () => void) => React.ReactNode;
  side?: 'start' | 'end';
  className?: string;
}) {
  const t = useUiStrings();
  const [open, setOpen] = React.useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="plain" size="icon" aria-label={t.openMenu} className={className} />}>
        <MenuIcon aria-hidden className="size-5!" />
      </SheetTrigger>
      <SheetContent side={side} title={title}>
        {children(() => setOpen(false))}
      </SheetContent>
    </Sheet>
  );
}
