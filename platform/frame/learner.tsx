import { getTranslations } from 'next-intl/server';
import { AccountLayout, LearnerShell } from '@platform/ui';
import { NotificationBell } from './bell';
import { HeaderTools } from './header-tools';
import { accountMenu, items, learnerPlaces, otherLanguage, requireViewer, schoolBrand, siteLinks, type Locale } from './index';

// Kept apart from index.tsx so other frames' pages do not ship this frame's client code.

/**
 * The signed-in learner's frame: where they learn (home, their courses, the
 * catalogue, live sessions, certificates) in the header and as phone tabs;
 * notifications as a bell beside the account menu, which holds the profile,
 * plans, affiliate links and personal data.
 */
export async function LearnerFrame({ locale, path, children }: { locale: Locale; path: string; children: React.ReactNode }) {
  const person = await requireViewer(locale, path);
  const { places, notifications, account } = await learnerPlaces(locale, path.split('?')[0]!);
  const language = await otherLanguage(locale, path);
  const [t, brand, links] = await Promise.all([getTranslations({ locale, namespace: 'core.frame' }), schoolBrand(locale), siteLinks(locale, path)]);
  const footer = links('footer', await items(locale, 'footer', path));
  return (
    <LearnerShell
      brand={brand}
      places={places}
      footer={{ links: footer.map((l) => ({ label: l.label, href: l.href })), note: t('rights', { name: brand.name, year: new Date().getFullYear() }) }}
      headerActions={
        <>
          <HeaderTools locale={locale} path={path} language={language} showLanguageName search="icon" languageNameAt="xl" />
          {notifications ? (
            <NotificationBell href={notifications.href} label={notifications.label} current={notifications.current} count={notifications.count} latest={notifications.latest} />
          ) : null}
        </>
      }
      account={await accountMenu(locale, person, path, false, account)}
    >
      {children}
    </LearnerShell>
  );
}

/**
 * An account page (profile, plans, affiliate links, personal data) in the learner frame: the
 * person and the account's places at the start, the page's title and cards beside them.
 */
export async function AccountFrame({
  locale,
  path,
  title,
  description,
  actions,
  children,
}: {
  locale: Locale;
  path: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const person = await requireViewer(locale, path);
  const [{ account }, profile, t] = await Promise.all([
    learnerPlaces(locale, path),
    items(locale, 'learner', path).then((list) => list.find((p) => p.href === `/${locale}/profile`)),
    getTranslations({ locale, namespace: 'core.frame' }),
  ]);
  return (
    <LearnerFrame locale={locale} path={path}>
      <AccountLayout
        person={{ name: person.name, email: person.email }}
        label={t('account')}
        places={[...(profile ? [profile] : []), ...account]}
        title={title}
        description={description}
        actions={actions}
      >
        {children}
      </AccountLayout>
    </LearnerFrame>
  );
}
