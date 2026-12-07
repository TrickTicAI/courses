import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { direction } from '@/platform/i18n/locales';
import { localeOf } from '@/platform/i18n';
import { messages } from '@/platform/i18n/messages.gen';
import { getSetting } from '@/platform/settings';
import { BrandStyle } from '@platform/ui';
import { latinFont } from '@platform/ui/fonts';
import { AppUiProvider } from './ui-provider';
import './base.css';
/**
 * Pages that read the session, headers or search parameters render per request; the
 * rest (public pages that declare it) are cached for up to 30 s, so a settings change
 * such as the brand colour shows within that time without a rebuild.
 */
export const revalidate = 30;
/**
 * Applies the theme the profile page stores in the `courses-theme` cookie before the first
 * paint, in the browser, so the layout never reads cookies and pages can stay cacheable.
 */
const THEME_SCRIPT =
  "try{var m=document.cookie.match(/(?:^|; )courses-theme=(light|dark)(?:;|$)/);if(m)document.documentElement.setAttribute('data-theme',m[1])}catch(e){}";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const locale = localeOf((await params).locale);
  setRequestLocale(locale);
  const [name, favicon, t] = await Promise.all([
    getSetting('site.name'),
    getSetting('settings.favicon'),
    getTranslations({ locale, namespace: 'core' }),
  ]);
  return {
    title: { default: name, template: '%s · ' + name },
    description: t('description'),
    icons: favicon ? { icon: favicon } : undefined,
  };
}
export default async function Layout({
  params,
  children,
}: {
  params: Promise<{ locale: string }>;
  children: React.ReactNode;
}) {
  const locale = localeOf((await params).locale);
  setRequestLocale(locale);
  const brandColor = await getSetting('site.brandColor');
  return (
    <html lang={locale} dir={direction(locale)} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <BrandStyle color={brandColor} />
        {/*
          Latin-script pages read in a self-hosted face; fetching it with the page keeps its
          late swap from re-laying out the text a phone measures as the largest paint.
        */}
        {locale !== 'he' && locale !== 'ar' && locale !== 'ru' && (
          <link rel="preload" as="font" href={latinFont} type="font/woff2" crossOrigin="anonymous" />
        )}
      </head>
      <body>
        <NextIntlClientProvider locale={locale} messages={messages[locale]}>
          <AppUiProvider locale={locale} strings={messages[locale].ui}>{children}</AppUiProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
