import { isLocale, languageName, type InterfaceLocale } from '../i18n/locales';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type { NavItem, SchoolBrand } from '@platform/ui';
import { appSession } from '../auth/admin-session';
import { getSetting } from '../settings';
import { navigation } from '../i18n/nav.gen';
import type { NavigationEntry } from '../http/module';
import { LazyAccountMenu as AccountMenu } from './account-menu-lazy';
import { NavIcon } from './icons';
import { MembersOnly, VisitorsOnly } from './public-account';

export { MembersOnly, VisitorsOnly };

export type Locale = InterfaceLocale;
export type Role = 'owner' | 'admin' | 'instructor' | 'learner';
export interface Viewer {
  id: string;
  name: string;
  email: string;
  role: Role;
  needsSecondStep?: boolean;
}
type Entry = NavigationEntry & { namespace: string };
export const entries = navigation as unknown as ReadonlyArray<Entry>;

/** The signed-in, active person for this request, or null. */
export async function viewer(): Promise<Viewer | null> {
  const session = await appSession(await headers());
  if (!session || session.user.banned) return null;
  const role = session.needsSecondStep ? 'learner' : session.user.role;
  return {
    needsSecondStep: session.needsSecondStep,
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    role: role === 'owner' || role === 'admin' || role === 'instructor' ? role : 'learner',
  };
}

/** A local path to come back to after signing in; anything else falls back to the home page. */
export function safeNext(locale: Locale, next: string | null | undefined) {
  return next && next.startsWith('/') && isLocale(next.split(/[/?#]/)[1]) && !/[\\\p{Cc}]/u.test(next) && !next.includes('//') ? next : '/' + locale;
}

/** Send a signed-out visitor to sign in and back to `path` afterwards. */
export async function requireViewer(locale: Locale, path: string) {
  const person = await viewer();
  if (!person) redirect(`/${locale}/sign-in?next=${encodeURIComponent('/' + locale + path)}`);
  if (person.needsSecondStep && path.startsWith('/admin')) redirect('/' + locale + '/profile?security=1');
  return person;
}

export async function schoolBrand(locale: Locale): Promise<SchoolBrand> {
  const [name, logo] = await Promise.all([getSetting('site.name'), getSetting('settings.logo')]);
  return { name, logo: logo ?? undefined, href: '/' + locale };
}

/**
 * The header's language switch: the other interface language when the owner has two enabled,
 * else the languages page. `availableLanguages` lists the languages this page exists in
 * (an owner-built page may not be translated yet); the switch still shows, and leads to the
 * other language's home when the page has no translation there.
 */
export async function otherLanguage(locale: Locale, path: string, availableLanguages?: string[]) {
  const languages = await getSetting('settings.languages');
  if (languages.length>2) return {href:'/'+locale+'/languages?next='+encodeURIComponent(path),label:languageName(locale,locale),lang:locale};
  const other = languages.find(l=>l!==locale);
  if (!other) return undefined;
  const t = await getTranslations({ locale: other, namespace: 'core.frame' });
  const translated = !availableLanguages || availableLanguages.includes(other);
  return { href: '/' + other + (translated ? path : ''), label: t('languageName'), lang: other };
}

export function ranked(area: NavigationEntry['area'], role?: Role) {
  return entries
    .filter((e) => (e.area ?? 'public') === area && (!e.ownerOnly || role === 'owner'))
    .map((e, i) => ({ e, i }))
    .sort((a, b) => (a.e.order ?? 100) - (b.e.order ?? 100) || a.i - b.i)
    .map(({ e }) => e);
}

/** Whether an entry's setting condition holds: a place shown only while the school uses it. */
async function shown(entry: Entry) {
  if (!entry.when) return true;
  const value = (await getSetting(entry.when.setting as Parameters<typeof getSetting>[0])) as Record<string, unknown>;
  return value[entry.when.field] === true;
}

export async function items(locale: Locale, area: NavigationEntry['area'], path: string, role?: Role) {
  const [t, list] = await Promise.all([
    getTranslations({ locale }),
    Promise.all(ranked(area, role).map(async (e) => ((await shown(e)) ? e : null))),
  ]);
  return list.filter((e): e is Entry => !!e).map(
      (e): NavItem => ({
        label: t(e.namespace + '.' + e.label),
        short: e.short ? t(e.namespace + '.' + e.short) : undefined,
        href: '/' + locale + e.path,
        icon: <NavIcon name={e.icon} />,
        current: path === e.path || path.startsWith(e.path + '/'),
      }),
    );
}

export async function accountMenu(locale: Locale, person: Viewer, path: string, showName?: boolean, places?: NavItem[]) {
  const t = await getTranslations({ locale, namespace: 'core.frame' });
  const admin =
    person.role === 'owner' || person.role === 'admin'
      ? (await items(locale, 'admin', '', person.role))[0]
      : undefined;
  return (
    <AccountMenu
      name={person.name}
      email={person.email}
      locale={locale}
      showName={showName}
      profile={{ href: `/${locale}/profile`, label: t('profile') }}
      places={places?.map(({ href, label, icon, current }) => ({ href, label, icon, current }))}
      admin={admin && !path.startsWith('/admin') ? { href: admin.href, label: t('admin') } : undefined}
      language={await otherLanguage(locale, path)}
      labels={{ account: t('account'), signOut: t('signOut'), signOutFailed: t('signOutFailed') }}
    />
  );
}

/**
 * A signed-in learner's places. The header and the phone tabs hold the five places where they
 * learn: home, their courses, the catalogue, live sessions and certificates. Everything about
 * their account (plans, affiliate links, personal data) goes in the account menu, and
 * notifications are the bell beside it.
 */
export async function learnerPlaces(locale: Locale, here: string) {
  const [learner, publicPlaces] = await Promise.all([items(locale, 'learner', here), items(locale, 'public', here)]);
  const at = (p: string) => '/' + locale + p;
  const bell = learner.find((p) => p.href === at('/notifications'));
  const entry = entries.find((e) => e.path === '/notifications');
  const notifications = bell && { ...bell, count: entry?.count, latest: entry?.latest };
  const find = (list: NavItem[], p: string) => list.find((item) => item.href === at(p));
  // A course's final quiz belongs to "My courses", where its breadcrumb starts.
  const quiz = /^\/courses\/[^/]+\/quiz$/.test(here);
  const home = find(learner, '/dashboard');
  const mine = find(learner, '/my-courses');
  const catalogue = find(publicPlaces, '/courses');
  const events = find(publicPlaces, '/events');
  const certificates = find(learner, '/certificates');
  const places = [
    home,
    mine && (quiz ? { ...mine, current: true } : mine),
    // The catalogue is "where you are" only on the catalogue itself, not on a course page.
    catalogue && { ...catalogue, current: here === '/courses' },
    events,
    certificates,
  ].filter((p): p is NavItem => !!p);
  const main = new Set([home, mine, certificates, bell, find(learner, '/profile')]);
  const account = learner.filter((p) => !main.has(p));
  return { places, notifications, account };
}

/** The owner's own header and footer links for this language, or the modules' defaults. */
export async function siteLinks(locale: Locale, path: string) {
  const custom = (await getSetting('pages.links'))[locale];
  return (area: 'header' | 'footer', defaults: NavItem[]) =>
    custom?.[area]?.length
      ? custom[area].map((link) => ({
          label: link.label,
          href: link.href.startsWith('/') ? '/' + locale + link.href : link.href,
          current: link.href === (path || '/') || (link.href !== '/' && path.startsWith(link.href + '/')),
        }))
      : defaults;
}

// The frames live in admin.tsx, learner.tsx and public.tsx: import them from there, so a page
// ships only the client code of the frame it renders.
export { pageMetadata, one, type PageProps } from './metadata';
