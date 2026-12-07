import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { locales, type Locale } from '../../../../lib/locales';
import { SCREENS, type Screen } from '../../../../lib/routes';
import { ScreenView } from '../../../../screens/views';

export function generateStaticParams() {
  return locales.flatMap((locale) => SCREENS.map((screen) => ({ locale, screen })));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; screen: string }> }): Promise<Metadata> {
  const { locale, screen } = await params;
  const t = await getTranslations({ locale, namespace: 'gallery' });
  return { title: t(`screenNames.${screen}`) };
}

export default async function Page({ params }: { params: Promise<{ locale: string; screen: string }> }) {
  const { locale, screen } = await params;
  setRequestLocale(locale);
  return <ScreenView locale={locale as Locale} screen={screen as Screen} />;
}
