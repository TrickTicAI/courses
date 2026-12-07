'use client';

import * as React from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Ellipsis, ListTree } from 'lucide-react';
import { UiLink } from '../lib/link';
import { Breadcrumb, type Crumb } from '../components/navigation';
import { Button } from '../components/button';
import { Sheet, SheetContent, SheetTrigger } from '../components/overlay';
import { cn } from '../lib/utils';
import { useUiStrings } from '../lib/strings';
import { BrandMark, NavList, SkipLink, type NavGroup, type NavItem, type SchoolBrand } from './parts';

const ownerRail = [
  'bg-[var(--owner-rail,var(--media))] text-on-media [--fg:var(--on-media)]',
  '[--fg-2:color-mix(in_srgb,var(--on-media)_64%,transparent)] [--fg-3:color-mix(in_srgb,var(--on-media)_58%,transparent)]',
  '[--line:color-mix(in_srgb,var(--on-media)_8%,transparent)] [--surface-2:color-mix(in_srgb,var(--on-media)_8%,transparent)]',
  '[--surface-3:color-mix(in_srgb,var(--on-media)_12%,transparent)] [--brand:var(--on-media)] [--on-brand:var(--media)] [--brand-soft:var(--surface-2)] [--on-brand-soft:var(--on-media)] [--ring:var(--on-media)]',
].join(' ');

// Size both parts from their contents before wrapping. On a shared line the title takes
// the spare space; on its own line the action grows to the full width.
const phonePageHeader = [
  'max-md:[&_[data-slot=heading-row]]:items-center',
  'max-md:[&_[data-slot=heading-copy]]:min-w-0 max-md:[&_[data-slot=heading-copy]]:max-w-full max-md:[&_[data-slot=heading-copy]]:flex-[999_1_auto]',
  'max-md:[&_[data-slot=heading-actions]]:min-w-0 max-md:[&_[data-slot=heading-actions]]:max-w-full max-md:[&_[data-slot=heading-actions]]:flex-auto',
  'max-md:[&_[data-slot=heading-actions]>:is(a,button)]:grow',
].join(' ');

// A faint dot field at the two fixed edges of the light-mode rail.
const railTexture = 'pointer-events-none absolute inset-x-0 -z-10 h-32 bg-[radial-gradient(circle,var(--line)_1px,transparent_1px)] bg-size-[0.625rem_0.625rem] mask-b-from-0% mask-b-to-100% dark:hidden';

const compactMark = 'min-w-0 [&>span:first-child]:size-7 [&>img]:size-7 [&>span:last-child]:text-sm';

const ownerTab = 'flex h-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-sm px-0.5 text-meta font-medium leading-tight text-fg-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-[current=page]:font-semibold aria-[current=page]:text-fg';
const tabIcon = 'flex h-7 w-12 max-w-full items-center justify-center rounded-full [&_svg]:size-5.5';

export function OwnerBreadcrumb({ items }: { items: Crumb[] }) {
  return (
    <Breadcrumb
      items={items}
      className="w-fit max-w-full rounded-sm bg-surface px-2.5 py-1.5 shadow-control ring-1 ring-line [&_[aria-current=page]]:whitespace-normal [&_[aria-current=page]]:wrap-anywhere"
    />
  );
}

const railFade = 'pointer-events-none absolute inset-x-0 z-10 flex h-10 justify-center from-(--owner-rail) from-25% to-transparent transition-opacity duration-(--motion-fast)';
const railChip = 'flex h-4 w-8 items-center justify-center rounded-full bg-surface-3 text-fg [&_svg]:size-3.5';

/**
 * The rail's places. The list fits a 900 px window even with Advanced open; on a shorter one it scrolls, and a fade with
 * a small chevron marks each edge that hides entries. Scroll padding the height of a fade keeps
 * the current place in the clear part when it is scrolled into view.
 */
function RailNavigation({ groups, label }: { groups: NavGroup[]; label: string }) {
  const nav = React.useRef<HTMLElement>(null);
  const [edges, setEdges] = React.useState({ above: false, below: false });
  React.useEffect(() => {
    const el = nav.current;
    if (!el) return;
    const measure = () => {
      const above = el.scrollTop > 1;
      const below = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
      setEdges((was) => (was.above === above && was.below === below ? was : { above, below }));
    };
    measure();
    el.addEventListener('scroll', measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => {
      el.removeEventListener('scroll', measure);
      observer.disconnect();
    };
  }, []);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <nav ref={nav} aria-label={label} className="scrollbar-subtle min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain scroll-py-11 px-2.5 pt-1 pb-1">
        <NavList groups={groups} dense />
      </nav>
      <div aria-hidden className={cn(railFade, 'top-0 items-start bg-linear-to-b pt-0.5', !edges.above && 'opacity-0')}>
        <span className={railChip}><ChevronUp strokeWidth={2.5} /></span>
      </div>
      <div aria-hidden className={cn(railFade, 'bottom-0 items-end bg-linear-to-t pb-1', !edges.below && 'opacity-0')}>
        <span className={railChip}><ChevronDown strokeWidth={2.5} /></span>
      </div>
    </div>
  );
}

export function AdminShell({
  brand,
  groups,
  tabs,
  account,
  bell,
  footer,
  breadcrumb,
  children,
  className,
}: {
  brand: SchoolBrand;
  groups: NavGroup[];
  /** Up to four fixed destinations in display order. The remaining destinations are in More. */
  tabs: NavItem[];
  account: React.ReactNode;
  /** The notification bell, beside the school's name in the rail and the phone header. */
  bell?: React.ReactNode;
  footer?: React.ReactNode;
  breadcrumb?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const t = useUiStrings();
  const [open, setOpen] = React.useState(false);
  const shown = tabs.slice(0, 4);
  const notShown = (item: NavItem) => !shown.some((tab) => tab.href === item.href);
  const overflow = groups.map((group) => ({
    ...group,
    items: group.items.filter(notShown),
    more: group.more && { ...group.more, items: group.more.items.filter(notShown) },
  })).filter((group) => group.items.length || group.more?.items.length);
  const moreCurrent = overflow.some((group) => [...group.items, ...(group.more?.items ?? [])].some((item) => item.current));
  const identity = (withBell: boolean) => (
    <div className="flex h-12 shrink-0 items-center gap-1 px-3">
      <BrandMark brand={brand} className={cn(compactMark, 'me-1 flex-1 py-1')} />
      {withBell ? bell : null}
      {footer}
    </div>
  );
  return (
    <div data-slot="admin-shell" className={cn('flex min-h-dvh flex-col bg-canvas [--work-max:none] md:flex-row', phonePageHeader, className)}>
      <SkipLink />
      <aside className={cn(ownerRail, 'sticky top-0 isolate hidden h-dvh w-60 shrink-0 flex-col border-e border-line md:flex')}>
        <span aria-hidden className={cn(railTexture, 'top-0')} />
        <span aria-hidden className={cn(railTexture, 'bottom-0 rotate-180')} />
        {identity(true)}
        <RailNavigation groups={groups} label={t.nav.main} />
        <div className="shrink-0 border-t border-line p-2">{account}</div>
      </aside>
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface ps-4 pe-2 md:hidden">
        <BrandMark brand={brand} className={compactMark} />
        <div className="flex items-center gap-1">
          {bell}
          {account}
        </div>
      </header>
      {/* A destination's title opens the work area at the same height whether the page starts
          with a PageBar or a Container. */}
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 pb-[calc(3.625rem+env(safe-area-inset-bottom))] outline-none has-[>[data-slot=builder]]:flex has-[>[data-slot=builder]]:flex-col md:pb-0 [&>[data-slot=container]:first-child]:pt-4 sm:[&>[data-slot=container]:first-child]:pt-6">
        {breadcrumb}
        {children}
      </main>
      <nav aria-label={t.nav.main} className={cn(ownerRail, 'fixed inset-x-0 bottom-0 z-40 border-t border-line pb-[env(safe-area-inset-bottom)] md:hidden')}>
        <ul className="mx-auto flex h-14.5 max-w-xl items-stretch px-1">
          {shown.map((item) => (
            <li key={item.href} className="min-w-0 flex-1">
              <UiLink href={item.href} aria-current={item.current ? 'page' : undefined} className={ownerTab}>
                <span className={cn(tabIcon, item.current && 'bg-on-media/12')}>{item.icon}</span>
                <span className="max-w-full text-center wrap-anywhere">{item.short ?? item.label}</span>
              </UiLink>
            </li>
          ))}
          <li className="min-w-0 flex-1">
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger aria-current={moreCurrent ? 'page' : undefined} className={cn(ownerTab, 'w-full cursor-pointer')}>
                <span className={cn(tabIcon, moreCurrent && 'bg-on-media/12')}><Ellipsis aria-hidden /></span>
                <span>{t.more}</span>
              </SheetTrigger>
              <SheetContent side="bottom" title={t.more} className={ownerRail}>
                {identity(false)}
                <nav aria-label={t.nav.main}>
                  <NavList groups={overflow} dense onNavigate={() => setOpen(false)} />
                </nav>
              </SheetContent>
            </Sheet>
          </li>
        </ul>
      </nav>
    </div>
  );
}

/* ---------- Course builder ---------- */

/** A course overview sits in the owner frame. The lesson writer supplies its own navigation. */
export function BuilderShell({
  embedded,
  brand,
  back,
  pageName,
  title,
  titleHref,
  titleLinkLabel,
  meta,
  actions,
  outlineTitle,
  outline,
  aside,
  asideLabel,
  children,
  className,
}: ({ embedded: true; brand?: never; back?: never; pageName?: never } | {
  embedded?: false;
  brand: SchoolBrand;
  back: { href: string; label: string };
  pageName: string;
}) & {
  title: React.ReactNode;
  /** Makes the title a link (a lesson's editor names its course, which opens the course's outline). */
  titleHref?: string;
  titleLinkLabel?: string;
  /** Beside the title: the state badge and the save status. */
  meta?: React.ReactNode;
  /** At the end of the bar: preview and the one main action. */
  actions?: React.ReactNode;
  outlineTitle?: string;
  /** The course's outline; a page without one (the course's own settings) uses the full width. */
  outline?: (close: () => void) => React.ReactNode;
  /**
   * The open part's settings: a full-height panel at the end on a wide screen, so the writing
   * surface and its settings fill the window; under the content on smaller screens.
   */
  aside?: React.ReactNode;
  /** Names the settings panel for assistive technology. */
  asideLabel?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const Content = embedded ? 'div' : 'main';
  return (
    <div data-slot="builder" className={cn('flex flex-col bg-canvas', embedded ? 'flex-1' : 'min-h-dvh lg:h-dvh lg:overflow-hidden', className)}>
      {!embedded && <SkipLink />}
      <header className={cn('shrink-0 border-b border-line', !embedded && 'z-40 bg-surface shadow-control')}>
        <div className="flex flex-col items-start gap-3 px-4 py-4 sm:px-10">
          {!embedded && (
            // The trail sits at the start, where every other owner page has it.
            <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2">
              <BrandMark brand={brand} className={compactMark} />
              <span aria-hidden className="h-5 w-px shrink-0 bg-line" />
              <OwnerBreadcrumb items={[back, { label: pageName }]} />
            </div>
          )}
          <div className="flex w-full flex-wrap items-end justify-between gap-x-4 gap-y-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="min-w-0 break-words text-xl font-bold leading-tight tracking-tight text-fg sm:text-2xl">
                {titleHref ? (
                  <UiLink href={titleHref} title={titleLinkLabel} className="inline-flex items-center gap-2 rounded-xs outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                    <ArrowLeft aria-hidden className="size-4 shrink-0 rtl:rotate-180" />
                    {title}
                  </UiLink>
                ) : (
                  title
                )}
              </h1>
              {meta ? <div className="flex flex-wrap items-center gap-2">{meta}</div> : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {outline && outlineTitle ? (
                <Sheet open={open} onOpenChange={setOpen}>
                  <SheetTrigger render={<Button variant="secondary" size="sm" className="lg:hidden" />}>
                    <ListTree aria-hidden />
                    {outlineTitle}
                  </SheetTrigger>
                  <SheetContent side="start" title={outlineTitle}>
                    {outline(() => setOpen(false))}
                  </SheetContent>
                </Sheet>
              ) : null}
              {actions}
            </div>
          </div>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        {outline ? (
          <nav
            aria-label={outlineTitle}
            className="hidden w-64 shrink-0 overflow-y-auto border-e border-line bg-surface px-4 py-5 lg:block"
          >
            {outline(() => {})}
          </nav>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col lg:max-xl:overflow-y-auto xl:flex-row">
          <Content id={embedded ? undefined : 'main'} tabIndex={embedded ? undefined : -1} className="flex min-w-0 flex-1 flex-col outline-none xl:overflow-y-auto sm:[&>div:first-child]:px-10">
            {children}
          </Content>
          {aside ? (
            <aside
              aria-label={asideLabel}
              className="border-line bg-surface px-4 py-5 max-xl:border-t sm:px-6 xl:w-80 xl:shrink-0 xl:overflow-y-auto xl:border-s xl:px-5"
            >
              {aside}
            </aside>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/* ---------- Setup wizard ---------- */
