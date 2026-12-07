'use client';

import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Languages, LayoutDashboard, LogOut, User } from 'lucide-react';
import {
  Avatar,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Ltr,
  toast,
} from '@platform/ui';

export interface AccountMenuProps {
  name: string;
  email: string;
  locale: string;
  showName?: boolean;
  profile: { href: string; label: string };
  /** The learner's account places (plans, affiliate links, personal data), under the profile. */
  places?: { href: string; label: string; icon?: ReactNode; current?: boolean }[];
  admin?: { href: string; label: string };
  language?: { href: string; label: string; lang: string };
  labels: { account: string; signOut: string; signOutFailed: string };
}

/** The signed-in person's menu: who they are, their profile and account places, the admin area, the language and sign-out. */
export function AccountMenu({ name, email, locale, showName, profile, places, admin, language, labels }: AccountMenuProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function signOut() {
    setPending(true);
    const response = await fetch('/api/accounts/sign-out', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    }).catch(() => null);
    setPending(false);
    if (!response?.ok) return toast.error(labels.signOutFailed);
    router.push('/' + locale);
    router.refresh();
  }
  return (
    <DropdownMenu>
      {showName ? (
        <DropdownMenuTrigger
          // The visible name starts the accessible name (WCAG 2.5.3, label in name).
          render={<Button variant="plain" className="h-9 w-full justify-start gap-2.5 rounded-sm px-1.5 max-md:w-auto max-md:h-11" aria-label={`${name}, ${labels.account}`} />}
        >
          <Avatar name={name} size="sm" decorative />
          <span className="truncate text-base font-medium text-fg max-md:sr-only">{name}</span>
        </DropdownMenuTrigger>
      ) : (
        <DropdownMenuTrigger render={<Button variant="plain" size="icon" aria-label={labels.account} className="rounded-full p-0.5" />}>
          <Avatar name={name} size="md" decorative />
        </DropdownMenuTrigger>
      )}
      <DropdownMenuContent className="max-w-xs min-w-56">
        <div className="flex min-w-0 flex-col gap-0.5 px-3 py-2">
          <span className="text-base font-medium text-fg">{name}</span>
          <span className="truncate text-sm text-fg-3">
            <Ltr>{email}</Ltr>
          </span>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuLinkItem render={<Link href={profile.href} />}>
          <User aria-hidden />
          {profile.label}
        </DropdownMenuLinkItem>
        {places?.map((place) => (
          <DropdownMenuLinkItem key={place.href} render={<Link href={place.href} aria-current={place.current ? 'page' : undefined} />}>
            {place.icon}
            {place.label}
          </DropdownMenuLinkItem>
        ))}
        {admin ? (
          <DropdownMenuLinkItem render={<Link href={admin.href} />}>
            <LayoutDashboard aria-hidden />
            {admin.label}
          </DropdownMenuLinkItem>
        ) : null}
        {language ? (
          <DropdownMenuLinkItem render={<Link href={language.href} lang={language.lang} />}>
            <Languages aria-hidden />
            {language.label}
          </DropdownMenuLinkItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={signOut} disabled={pending}>
          <LogOut aria-hidden className="icon-dir" />
          {labels.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
