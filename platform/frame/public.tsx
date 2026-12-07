import { getTranslations } from 'next-intl/server';
import { GraduationCap, House, LogIn } from 'lucide-react';
import { BrandMark, LinkButton, PublicFooter, SkipLink } from '@platform/ui';
import { getSetting } from '../settings';
import { HeaderTools, ThemeSwitch } from './header-tools';
import { PublicSession } from './public-account';
import { PublicTabBar, PublicAccountCorner, PublicMenuSignIn, SessionHeader } from './public-chrome';
import { entries, items, learnerPlaces, otherLanguage, schoolBrand, siteLinks, type Locale } from './index';

// Kept apart from index.tsx so other frames' pages do not ship this frame's client code.

/**
 * The public site's header and footer around a page. Nothing here reads the
 * session on the server: the account corner is decided in the browser, so
 * pages that show no personal data can be cached and shared between visitors.
 */
export async function PublicFrame({
  locale,
  path,
  children,
  availableLanguages,
  themeFormWrapper,
  account = true,
  variant = 'site',
}: {
  locale: Locale;
  path: string;
  children: React.ReactNode;
  availableLanguages?: string[];
  /** Auth forms enhance the native theme switch to preserve in-progress fields. */
  themeFormWrapper?: React.ComponentType<{ children: React.ReactNode }>;
  /** Leave out the sign-in corner (the sign-in pages themselves). */
  account?: boolean;
  variant?: 'site' | 'compact';
}) {
  const [brand, language] = await Promise.all([schoolBrand(locale), otherLanguage(locale, path, availableLanguages)]);
  if (variant === 'compact') {
    const legal = await getTranslations({ locale, namespace: 'settings.nav' });
    return (
      <div data-slot="public-frame" className="flex min-h-dvh flex-col bg-surface">
        <header data-slot="public-header" className="border-b border-line">
          <SkipLink />
          <div className="mx-auto flex h-14 max-w-screen-2xl items-center justify-between gap-4 px-4 sm:px-8">
            <BrandMark brand={brand} />
            <div className="flex shrink-0 items-center gap-1">
              <HeaderTools showLanguageName compact locale={locale} path={path} language={language} themeFormWrapper={themeFormWrapper} />
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">{children}</main>
        <footer data-slot="public-footer" className="flex flex-wrap justify-center gap-x-4 border-t border-line px-4 py-2 text-sm text-fg-2">
          {(['terms', 'privacy', 'accessibility'] as const).map((key) => (
            <a key={key} href={`/${locale}/${key}`} className="rounded-xs py-1 hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              {legal(key)}
            </a>
          ))}
        </footer>
      </div>
    );
  }
  const [t, signup, adminPlaces, member, ui] = await Promise.all([
    getTranslations({ locale, namespace: 'core.frame' }),
    getSetting('auth.signup'),
    items(locale, 'admin', '', 'owner'),
    learnerPlaces(locale, path),
    items(locale, 'public', path),
  ]);
  const courses = await getTranslations({ locale, namespace: 'courses' });
  const visitorTabs = [
    { label: courses('nav.home'), href: `/${locale}`, icon: <House aria-hidden />, current: !path || path === '/' },
    // The catalogue keeps its menu name ("Catalogue") on the phone's tabs too.
    ...ui.filter((item) => item.href === `/${locale}/courses` || item.href === `/${locale}/events`),
    { label: t('signIn'), href: `/${locale}/sign-in`, icon: <LogIn aria-hidden className="icon-dir" />, current: path === '/sign-in' },
  ];
  const links = await siteLinks(locale, path);
  const footerLinks = links('footer', await items(locale, 'footer', path));
  return (
    <PublicSession>
      <div data-slot="public-frame" className="flex min-h-dvh flex-col bg-canvas">
        <SessionHeader
          brand={brand}
          links={links('header', ui)}
          member={member.places}
          actions={
            <>
              <HeaderTools showLanguageName locale={locale} path={path} language={language} themeFormWrapper={themeFormWrapper} />
              {account ? (
              <PublicAccountCorner
                menu={{
                  locale,
                  profile: { href: `/${locale}/profile`, label: t('profile') },
                  places: member.account.map(({ href, label, icon }) => ({ href, label, icon })),
                  language,
                  labels: { account: t('account'), signOut: t('signOut'), signOutFailed: t('signOutFailed') },
                  adminLabel: t('admin'),
                }}
                adminHref={adminPlaces.find((p) => !entries.find((e) => '/' + locale + e.path === p.href)?.ownerOnly)?.href}
                signIn={{ href: `/${locale}/sign-in`, label: t('signIn') }}
                register={signup ? { href: `/${locale}/register`, label: t('registerShort') } : undefined}
                notifications={member.notifications ? { href: member.notifications.href, label: member.notifications.label, count: member.notifications.count, latest: member.notifications.latest } : undefined}
              />
              ) : null}
            </>
          }
          menuActions={
            <>
              {path !== '/courses' ? (
                <LinkButton variant="plain" href={`/${locale}/courses#catalogue-search`}>{courses('catalogue.search')}</LinkButton>
              ) : null}
              <ThemeSwitch locale={locale} path={path} themeFormWrapper={themeFormWrapper} inMenu />
              {account ? (
                <PublicMenuSignIn
                  href={`/${locale}/sign-in`}
                  label={t('signIn')}
                  register={signup ? { href: `/${locale}/register`, label: t('registerShort') } : undefined}
                />
              ) : null}
              {language ? (
                <LinkButton variant="ghost" href={language.href} lang={language.lang}>
                  {language.label}
                </LinkButton>
              ) : null}
            </>
          }
        />
        <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
          {children}
        </main>
        <PublicFooter
          brand={brand}
          columns={footerLinks.length ? [{ title: t('about'), links: footerLinks.map((l) => ({ label: l.label, href: l.href })) }] : []}
          bottom={
            <>
              <span>{t('rights', { name: brand.name, year: new Date().getFullYear() })}</span>
              <span className="inline-flex items-center gap-1.5">
                <GraduationCap aria-hidden className="size-4" />
                {t('madeWith')}
              </span>
            </>
          }
        />
        <PublicTabBar member={member.places} visitor={visitorTabs} />
      </div>
    </PublicSession>
  );
}
