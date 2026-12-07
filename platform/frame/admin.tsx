import { getTranslations } from 'next-intl/server';
import { ExternalLink, Wrench } from 'lucide-react';
import { AdminShell, OwnerBreadcrumb, LinkButton, StatusPage, art } from '@platform/ui';
import { NotificationBell } from './bell';
import { accountMenu, items, learnerPlaces, ranked, requireViewer, schoolBrand, type Locale } from './index';

// The owner frame lives apart from index.tsx so learner and public pages do not ship its
// client code (every client component a server module imports joins the page's first load).

/** The owner's and admins' frame: every module's admin places in the side navigation. */
export async function AdminFrame({
  locale,
  path,
  ownerOnly,
  pageName,
  sectionPath,
  children,
}: {
  locale: Locale;
  /** This page's path without the locale, e.g. `/admin/users`. */
  path: string;
  /** Owners only: admins see the forbidden page. */
  ownerOnly?: boolean;
  /** The full name of a detail page within a navigation destination. */
  pageName?: string;
  /** For a related page with its own route outside the destination's path. */
  sectionPath?: string;
  children: React.ReactNode;
}) {
  const person = await requireViewer(locale, path);
  const t = await getTranslations({ locale, namespace: 'core.frame' });
  if (
    (person.role !== 'owner' && person.role !== 'admin') ||
    (ownerOnly && person.role !== 'owner')
  )
    return (
      <div className="flex min-h-dvh flex-col bg-canvas">
        <StatusPage
          art={art.lock}
          code="403"
          title={t('forbiddenTitle')}
          description={t('forbiddenText')}
          action={
            <LinkButton variant="primary" size="lg" href={'/' + locale}>
              {t('backHome')}
            </LinkButton>
          }
        />
      </div>
    );
  const [places, { notifications }] = await Promise.all([items(locale, 'admin', sectionPath ?? path, person.role), learnerPlaces(locale, path)]);
  const orders = ranked('admin', person.role).map((e) => e.order ?? 100);
  // The side navigation in four headed groups by each entry's order: content (below 20),
  // people (20s), sales (30–79) and the school itself (80 and up).
  const bands = [
    [0, 20, 'navContent'],
    [20, 30, 'navPeople'],
    [30, 80, 'navSales'],
    [80, Infinity, 'navSchool'],
  ] as const;
  // The school's rarely visited places (sign-in security, developer tools, system health:
  // order 91 and up) fold under one "Advanced" row so the whole rail fits a 900 px window.
  const advanced = places.filter((_, i) => orders[i]! > 90);
  const groups = bands
    .map(([from, to, label]) => ({
      label: t(label),
      items: places.filter((_, i) => orders[i]! >= from && orders[i]! < to && orders[i]! <= 90),
      more: label === 'navSchool' && advanced.length ? { label: t('navAdvanced'), icon: <Wrench aria-hidden />, items: advanced } : undefined,
    }))
    .filter((group) => group.items.length || group.more);
  // A phone's tabs lead with the places an owner checks most; the rest wait behind "More".
  const tabs = ['/admin/courses', '/admin/users', '/admin/orders', '/admin/analytics']
    .flatMap((path) => places.filter((place) => place.href === '/' + locale + path));
  const group = groups.find((group) => [...group.items, ...(group.more?.items ?? [])].some((place) => place.current));
  const current = places.find((place) => place.current);
  // Every owner page opens with the same trail above its title: the rail's group, the
  // destination and, on a page below a destination, that page's own name.
  return (
    <AdminShell
      brand={await schoolBrand(locale)}
      groups={groups}
      breadcrumb={group && current ? (
        <div className="px-4 pt-4 sm:px-10 sm:pt-6 [&+[data-slot=container]]:pt-4 [&+[data-slot=page-bar]]:pt-4">
          <OwnerBreadcrumb
            items={[
              ...(group.label !== current.label ? [{ label: group.label }] : []),
              ...(group.more?.items.includes(current) ? [{ label: group.more.label }] : []),
              pageName ? { label: current.label, href: current.href } : { label: current.label },
              ...(pageName ? [{ label: pageName }] : []),
            ]}
          />
        </div>
      ) : undefined}
      tabs={tabs}
      account={await accountMenu(locale, person, path, true)}
      bell={notifications ? (
        <NotificationBell href={notifications.href} label={notifications.label} count={notifications.count} latest={notifications.latest} className="size-8 pointer-coarse:size-11" />
      ) : undefined}
      footer={
        <LinkButton variant="plain" size="icon-sm" href={'/' + locale} aria-label={t('viewSite')} title={t('viewSite')}>
          <ExternalLink aria-hidden />
        </LinkButton>
      }
    >
      {children}
    </AdminShell>
  );
}
