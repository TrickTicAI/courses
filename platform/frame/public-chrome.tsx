'use client';

import * as React from 'react';
import { LinkButton, NavLinks, PublicHeader, Skeleton, TabBar, useUiStrings, type NavItem } from '@platform/ui';
import type { AccountMenuProps } from './account-menu';
import { LazyAccountMenu as AccountMenu } from './account-menu-lazy';
import { usePublicSession } from './public-account';
import { NotificationBell } from './bell';

// The public header's session-aware parts, kept apart from the session itself so pages that
// only need MembersOnly or VisitorsOnly do not ship the public header.

export function PublicAccountCorner({
  menu,
  adminHref,
  signIn,
  register,
  notifications,
}: {
  menu: Omit<AccountMenuProps, 'name' | 'email' | 'admin'> & { adminLabel: string };
  adminHref?: string;
  /** The bell a signed-in learner has in their own header too. */
  notifications?: { href: string; label: string; count?: string; latest?: string };
  signIn: { href: string; label: string };
  /** The header's short sign-up label, the same at every width; the pages' own calls to action say more. */
  register?: { href: string; label: string };
}) {
  const shared = usePublicSession();
  const session = shared === false ? undefined : shared;
  if (session === undefined) return <Skeleton className="h-8 w-20 rounded-full" />;
  if (session?.user) {
    const staff = session.user.role === 'owner' || session.user.role === 'admin';
    const { adminLabel, ...rest } = menu;
    return (
      <>
      {notifications ? <NotificationBell href={notifications.href} label={notifications.label} count={notifications.count} latest={notifications.latest} /> : null}
      <AccountMenu
        {...rest}
        name={session.user.name}
        email={session.user.email}
        admin={staff && adminHref ? { href: adminHref, label: adminLabel } : undefined}
      />
      </>
    );
  }
  // The header's account action is always outlined, on every page and width: the page's own main
  // action is the one filled button in view.
  return (
    <>
      <LinkButton variant={register ? 'plain' : 'secondary'} size="sm" href={signIn.href} className={register ? 'hidden sm:inline-flex' : undefined}>
        {signIn.label}
      </LinkButton>
      {register ? (
        <LinkButton variant="secondary" size="sm" href={register.href}>
          {register.label}
        </LinkButton>
      ) : null}
    </>
  );
}

/** The phone menu's sign-in and sign-up links, for visitors only. */
export function PublicMenuSignIn({ href, label, register }: { href: string; label: string; register?: { href: string; label: string } }) {
  const shared = usePublicSession();
  const session = shared === false ? undefined : shared;
  if (session?.user || session === undefined) return null;
  return (
    <>
      {register ? (
        <LinkButton variant="secondary" href={register.href}>
          {register.label}
        </LinkButton>
      ) : null}
      <LinkButton variant="ghost" href={href}>
        {label}
      </LinkButton>
    </>
  );
}

/**
 * The public header, decided in the browser: for a visitor the site's places
 * and the phone menu; for a signed-in learner the same places as their learner
 * header and no phone menu (they have bottom tabs), so the header does not
 * change when they open a course page or the catalogue.
 */
export function SessionHeader({ member, ...props }: React.ComponentProps<typeof PublicHeader> & { member: NavItem[] }) {
  // The page's one shared session lookup: no second request for the header.
  const session = usePublicSession();
  const signedIn = !!(session && session.user);
  return <PublicHeader {...props} nav={<NavLinks items={signedIn ? member : props.links} variant="underline" />} hideMenu={signedIn} />;
}

/** Public pages keep the same phone navigation geometry when the session resolves. */
export function PublicTabBar({ member, visitor }: { member: NavItem[]; visitor: NavItem[] }) {
  const session = usePublicSession();
  const t = useUiStrings();
  return (
    <>
      <div aria-hidden className="public-tab-spacer box-content shrink-0 border-t border-transparent md:hidden" />
      <TabBar items={session && session.user ? member : visitor} label={t.nav.main} />
    </>
  );
}
