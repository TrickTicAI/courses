'use client';

import * as React from 'react';
import {
  BookOpen,
  ChartLine,
  Compass,
  ExternalLink,
  GraduationCap,
  House,
  LogOut,
  Mail,
  Settings,
  Tag,
  User,
  Users,
} from 'lucide-react';
import {
  Avatar,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  LinkButton,
  PublicFooter,
  PublicHeader,
  type NavGroup,
  type NavItem,
  type SchoolBrand,
} from '@platform/ui';
import { content } from '../content/school';
import type { Locale } from './locales';
import { GalleryLink } from './link';

export const href = (locale: Locale, path: string) => `/${locale}/${path.replace(/^\/|\/$/g, '')}/`.replace(/\/\/$/, '/');
export const otherLocale = (locale: Locale): Locale => (locale === 'en' ? 'he' : 'en');

export function useFrame(locale: Locale) {
  const c = content[locale];
  const brand: SchoolBrand = { name: c.school.name, href: href(locale, 'screens/home') };
  const publicLinks = (current?: string): NavItem[] => [
    { label: c.nav.courses, href: href(locale, 'screens/course'), current: current === 'courses' },
    { label: c.nav.about, href: href(locale, 'screens/home') + '#about' },
    { label: c.nav.pricing, href: href(locale, 'screens/home') + '#questions' },
  ];
  const places = (current: string): NavItem[] => [
    { label: c.nav.home, href: href(locale, 'frames/learner'), icon: <House aria-hidden />, current: current === 'home' },
    { label: c.nav.myCourses, href: href(locale, 'screens/lesson'), icon: <BookOpen aria-hidden />, current: current === 'mine' },
    { label: c.nav.catalog, href: href(locale, 'screens/course'), icon: <Compass aria-hidden />, current: current === 'catalog' },
    { label: c.nav.profile, href: href(locale, 'frames/learner') + '#profile', icon: <User aria-hidden />, current: current === 'profile' },
  ];
  const a = c.admin.nav;
  const adminGroups = (current: string): NavGroup[] => [
    {
      items: [
        { label: a.dashboard, href: href(locale, 'frames/admin'), icon: <House aria-hidden />, current: current === 'home' },
        { label: a.courses, href: href(locale, 'screens/admin-courses'), icon: <BookOpen aria-hidden />, current: current === 'courses' },
        { label: a.students, href: href(locale, 'frames/admin') + '#students', icon: <Users aria-hidden />, count: 3 },
        { label: a.sales, href: href(locale, 'frames/admin') + '#sales', icon: <ChartLine aria-hidden /> },
      ],
    },
    {
      label: a.grow,
      items: [
        { label: a.coupons, href: href(locale, 'frames/admin') + '#coupons', icon: <Tag aria-hidden /> },
        { label: a.emails, href: href(locale, 'frames/admin') + '#emails', icon: <Mail aria-hidden /> },
      ],
    },
    {
      label: a.school,
      items: [{ label: a.settings, href: href(locale, 'frames/wizard'), icon: <Settings aria-hidden /> }],
    },
  ];
  const adminTabs = (current: string): NavItem[] => [
    { label: a.dashboard, href: href(locale, 'frames/admin'), icon: <House aria-hidden />, current: current === 'home' },
    { label: a.courses, href: href(locale, 'screens/admin-courses'), icon: <BookOpen aria-hidden />, current: current === 'courses' },
    { label: a.students, href: href(locale, 'frames/admin') + '#students', icon: <Users aria-hidden /> },
    { label: a.sales, href: href(locale, 'frames/admin') + '#sales', icon: <ChartLine aria-hidden /> },
  ];
  return { c, brand, publicLinks, places, adminGroups, adminTabs };
}

export function AccountMenu({ locale, name = 'Dana Levi', showName }: { locale: Locale; name?: string; showName?: boolean }) {
  const c = content[locale];
  const display = locale === 'he' ? 'דנה לוי' : name;
  return (
    <DropdownMenu>
      {showName ? (
        <DropdownMenuTrigger render={<Button variant="plain" className="h-9 w-full justify-start gap-2.5 rounded-sm px-1.5 max-md:w-auto max-md:h-11" />}>
          <Avatar name={display} size="sm" decorative />
          <span className="truncate text-base font-medium text-fg max-md:sr-only">{display}</span>
        </DropdownMenuTrigger>
      ) : (
        <DropdownMenuTrigger render={<Button variant="plain" size="icon" aria-label={c.nav.account} className="rounded-full p-0.5" />}>
          <Avatar name={display} size="sm" decorative />
        </DropdownMenuTrigger>
      )}
      <DropdownMenuContent>
        <div className="flex flex-col px-2.5 py-2">
          <span className="text-base font-medium text-fg">{display}</span>
          <span className="text-sm text-fg-3">
            <bdi dir="ltr">dana@example.com</bdi>
          </span>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuLinkItem render={<GalleryLink href={href(locale, 'frames/learner')} />}>
          <User aria-hidden />
          {c.nav.profile}
        </DropdownMenuLinkItem>
        <DropdownMenuLinkItem render={<GalleryLink href={href(otherLocale(locale), 'frames/learner')} />}>
          <ExternalLink aria-hidden />
          {c.nav.language}
        </DropdownMenuLinkItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem>
          <LogOut aria-hidden className="icon-dir" />
          {c.nav.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SitePublicHeader({ locale, current }: { locale: Locale; current?: string }) {
  const { c, brand, publicLinks } = useFrame(locale);
  return (
    <PublicHeader
      brand={brand}
      links={publicLinks(current)}
      actions={
        <>
          <LinkButton variant="plain" size="sm" href={href(otherLocale(locale), 'screens/home')} lang={otherLocale(locale)} className="hidden sm:inline-flex">
            {c.nav.language}
          </LinkButton>
          <LinkButton variant="ghost" size="sm" href={href(locale, 'frames/sign-in')} className="hidden sm:inline-flex">
            {c.nav.signIn}
          </LinkButton>
          <LinkButton variant="primary" size="sm" href={href(locale, 'screens/course')}>
            {c.nav.start}
          </LinkButton>
        </>
      }
      menuActions={
        <>
          <LinkButton variant="secondary" href={href(locale, 'frames/sign-in')}>
            {c.nav.signIn}
          </LinkButton>
          <LinkButton variant="ghost" href={href(otherLocale(locale), 'screens/home')} lang={otherLocale(locale)}>
            {c.nav.language}
          </LinkButton>
        </>
      }
    />
  );
}

export function SitePublicFooter({ locale }: { locale: Locale }) {
  const { c, brand } = useFrame(locale);
  return (
    <PublicFooter
      brand={brand}
      tagline={c.school.tagline}
      columns={c.footer.columns.map((col) => ({ title: col.title, links: col.links.map((label) => ({ label, href: '#' + encodeURIComponent(label) })) }))}
      bottom={
        <>
          <span>{c.footer.rights}</span>
          <span className="inline-flex items-center gap-1.5">
            <GraduationCap aria-hidden className="size-4" />
            {c.footer.madeWith}
          </span>
        </>
      }
    />
  );
}
