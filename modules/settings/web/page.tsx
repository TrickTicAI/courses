import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { CreditCard, Globe, HardDrive, KeyRound, LifeBuoy, Mail, Palette, Scale, UserPlus } from 'lucide-react';
import { AreaTabs, PageBar, PageBody } from '@platform/ui';
import { localeOf } from '../../../platform/i18n';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { AdminFrame } from '../../../platform/frame/admin';
import { one, pageMetadata, viewer, type PageProps } from '../../../platform/frame';
import { ownerSite } from '../server/service';
import { BrandingSection, EmailSection, GoogleSection, RegionSection, SignupSection, SupportSection } from './sections';
import { LazyLegalSection as LegalSection } from './legal-lazy';
import { SchoolPreview } from './preview';
import { previewCourses } from './preview-courses';

export const generateMetadata = pageMetadata('settings.page');
const PARTS = ['branding', 'region', 'signup', 'support', 'email', 'google', 'legal'] as const;
type Part = (typeof PARTS)[number];
const icons: Record<Part, React.ReactNode> = {
  branding: <Palette aria-hidden />,
  region: <Globe aria-hidden />,
  signup: <UserPlus aria-hidden />,
  support: <LifeBuoy aria-hidden />,
  email: <Mail aria-hidden />,
  google: <KeyRound aria-hidden />,
  legal: <Scale aria-hidden />,
};

export default async function SettingsPage({ params, searchParams }: PageProps) {
  const locale = localeOf((await params).locale);
  const requested = one((await searchParams).section);
  if (requested === 'payments') redirect(`/${locale}/admin/payments`);
  const part: Part = PARTS.find((x) => x === requested) ?? 'branding';
  const person = await viewer();
  const settings = person?.role === 'owner' ? await ownerSite(await headers()) : null;
  const [t, media, courses] = await Promise.all([
    getTranslations({ locale, namespace: 'settings.page' }),
    getTranslations({ locale, namespace: 'video' }),
    settings && ['branding', 'region', 'email'].includes(part) ? previewCourses(locale) : [],
  ]);
  const href = (x: Part) => `/${locale}/admin/settings?section=${x}`;
  // The school's parts as tabs under the title; payments and storage have pages of their own.
  const tabs = [
    ...PARTS.map((x) => ({ label: t(`tabs.${x}`), href: href(x), icon: icons[x], current: x === part })),
    { label: t('tabs.payments'), href: `/${locale}/admin/payments`, icon: <CreditCard aria-hidden /> },
    { label: media('page.short'), href: `/${locale}/admin/media`, icon: <HardDrive aria-hidden /> },
  ];
  return (
    <AdminFrame locale={locale} path="/admin/settings" ownerOnly>
      {settings && person ? (
        <>
          <PageBar title={t('title')} info={t('lead')} />
          <PageBody>
            <AreaTabs label={t('parts')} items={tabs} />
            <SchoolPreview school={{ ...settings.branding, host: new URL(bootstrap().APP_URL).host, courses }}>
            {part === 'branding' ? <BrandingSection initial={settings.branding} /> : null}
            {part === 'region' ? <RegionSection initial={settings.region} /> : null}
            {part === 'signup' ? <SignupSection initial={settings.signup} mail={settings.integrations.smtp} emailHref={href('email')} /> : null}
            {part === 'support' ? <SupportSection initial={settings.support} /> : null}
            {part === 'email' ? <EmailSection initial={settings.smtp} locale={locale} testTo={person.email} /> : null}
            {part === 'google' ? (
              <GoogleSection clientId={settings.googleClientId} callbackUrl={new URL('/api/auth/callback/google', bootstrap().APP_URL).href} />
            ) : null}
            {part === 'legal' ? <LegalSection initial={settings.legal} languages={settings.region.languages} /> : null}
            </SchoolPreview>
          </PageBody>
        </>
      ) : null}
    </AdminFrame>
  );
}
