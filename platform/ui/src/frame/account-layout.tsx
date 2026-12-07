'use client';

import * as React from 'react';
import { cn } from '../lib/utils';
import { ChevronDown } from 'lucide-react';
import { UiLink } from '../lib/link';
import { Avatar } from '../components/navigation';
import { Button } from '../components/button';
import type { NavItem } from './parts';

/**
 * A learner's account pages (profile, plans, affiliate links, personal data), the way course
 * platforms lay out account settings: who they are and the account's places in a column at
 * the start, the open page's title and its white cards beside it. On a phone the places
 * become one dropdown above the title, named after the open page.
 */
/**
 * An e-mail address that wraps only where it reads naturally: before the "@" and after each
 * dot. A part longer than the line still wraps anywhere instead of running out of its box.
 */
export function EmailText({ value }: { value: string }) {
  const parts = value.split(/(?=@)|(?<=\.)/);
  return (
    <>
      {parts.map((part, i) => (
        <React.Fragment key={i}>
          {i ? <wbr /> : null}
          {part}
        </React.Fragment>
      ))}
    </>
  );
}

type PlacesMenuProps = { label: string; places: NavItem[]; current: NavItem };

/** The phone's dropdown trigger, named by what it opens and where you are: "Your account: Profile". */
const PlacesTrigger = React.forwardRef<HTMLButtonElement, React.ComponentProps<typeof Button> & { label: string; current: NavItem }>(
  function PlacesTrigger({ label, current, ...props }, ref) {
    return (
      <Button ref={ref} variant="secondary" className="w-full justify-between" {...props}>
        <span className="flex min-w-0 items-center gap-2 [&_svg]:size-4 [&_svg]:shrink-0">
          <span className="sr-only">{label}: </span>
          {current.icon}
          <span className="truncate">{current.label}</span>
        </span>
        <ChevronDown aria-hidden />
      </Button>
    );
  },
);

/**
 * The account's places on a phone. The menu's code loads on the first press, so it stays out
 * of every page's first load; until then the trigger is a plain button that opens it.
 */
function AccountPlacesMenu(props: PlacesMenuProps) {
  const [Menu, setMenu] = React.useState<typeof import('./account-places-menu').AccountPlacesDropdown>();
  if (Menu) return <Menu {...props} Trigger={PlacesTrigger} defaultOpen />;
  return (
    <PlacesTrigger
      label={props.label}
      current={props.current}
      aria-haspopup="menu"
      aria-expanded={false}
      onClick={async () => {
        const { AccountPlacesDropdown } = await import('./account-places-menu');
        setMenu(() => AccountPlacesDropdown);
      }}
    />
  );
}

export function AccountLayout({
  person,
  label,
  places,
  title,
  description,
  actions,
  children,
  className,
}: {
  person: { name: string; email: string };
  /** The navigation's accessible name ("Your account"). */
  label: string;
  places: NavItem[];
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const current = places.find((item) => item.current) ?? places[0];
  const link = (item: NavItem) => (
    <UiLink
      href={item.href}
      aria-current={item.current ? 'page' : undefined}
      className="flex h-10 items-center gap-3 rounded-md px-3 text-base text-fg-2 outline-none transition-colors duration-(--motion-fast) hover:bg-surface-2 hover:text-fg focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-brand-soft aria-[current=page]:font-medium aria-[current=page]:text-on-brand-soft [&_svg]:size-4.5 [&_svg]:shrink-0"
    >
      {item.icon}
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
    </UiLink>
  );
  return (
    <div data-slot="account-layout" className={cn('mx-auto w-full max-w-page px-4 py-6 sm:px-10 sm:py-8', className)}>
      <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-20 lg:self-start lg:pt-1">
          <div className="hidden min-w-0 items-center gap-3 px-1 lg:flex">
            <Avatar name={person.name} size="md" decorative />
            <div className="flex min-w-0 flex-col items-start">
              <span className="max-w-full truncate text-base font-semibold text-fg">{person.name}</span>
              {/* Written left to right in every language, and wrapped rather than cut, so it can be read whole. */}
              <span dir="ltr" className="max-w-full text-xs wrap-anywhere text-fg-3 rtl:text-right">
                <EmailText value={person.email} />
              </span>
            </div>
          </div>
          <nav aria-label={label}>
            <ul className="hidden flex-col gap-0.5 lg:flex">
              {places.map((item) => (
                <li key={item.href}>{link(item)}</li>
              ))}
            </ul>
            {current ? (
              <div className="lg:hidden">
                <AccountPlacesMenu label={label} places={places} current={current} />
              </div>
            ) : null}
          </nav>
        </aside>
        <div className="flex min-w-0 flex-col gap-5 sm:gap-6">
          <header data-slot="page-header" className="flex flex-wrap items-end gap-x-4 gap-y-3">
            <div className="flex min-w-40 flex-1 flex-col gap-1 max-sm:basis-full">
              <h1 className="text-xl font-bold tracking-tight text-fg sm:text-2xl">{title}</h1>
              {description ? <p className="max-w-prose text-base text-fg-3">{description}</p> : null}
            </div>
            {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
          </header>
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * One part of an account page as a white card: an optional 3D picture, its title and one line
 * under it, the content, and its actions on a quiet footer. `tone="danger"` marks the part that
 * ends something (deleting the account).
 */
export function AccountCard({
  title,
  description,
  art,
  action,
  footer,
  tone,
  children,
  className,
  ...props
}: Omit<React.ComponentProps<'section'>, 'title'> & {
  title: React.ReactNode;
  description?: React.ReactNode;
  art?: string;
  /** A small control at the end of the title line (a status chip, a secondary link). */
  action?: React.ReactNode;
  footer?: React.ReactNode;
  tone?: 'danger';
}) {
  const id = React.useId();
  return (
    <section
      aria-labelledby={id}
      data-slot="account-card"
      className={cn('flex flex-col rounded-lg bg-surface text-fg shadow-card', tone === 'danger' && 'ring-1 ring-danger/30', className)}
      {...props}
    >
      <div className="flex items-start gap-4 p-5 sm:p-6">
        {art ? <img src={art} alt="" aria-hidden className="size-11 shrink-0 object-contain" /> : null}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id={id} className={cn('text-md font-semibold', tone === 'danger' ? 'text-danger' : 'text-fg')}>
            {title}
          </h2>
          {description ? <p className="text-base text-fg-2">{description}</p> : null}
        </div>
        {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
      </div>
      {children ? <div className="flex flex-col gap-5 px-5 pb-5 sm:px-6 sm:pb-6">{children}</div> : null}
      {footer ? (
        <div className="mt-auto flex flex-wrap items-center justify-end gap-2 rounded-b-lg border-t border-line bg-surface-2/50 px-5 py-3.5 sm:px-6">{footer}</div>
      ) : null}
    </section>
  );
}
