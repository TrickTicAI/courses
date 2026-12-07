import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { locales, type Locale } from '../../../../../lib/locales';
import { DIRECTIONS, type DirectionName } from '../../../../../lib/routes';
import { DirectionView } from '../../../../../screens/views';

const SCREENS = ['home', 'course'] as const;

export function generateStaticParams() {
  return locales.flatMap((locale) => DIRECTIONS.flatMap((direction) => SCREENS.map((screen) => ({ locale, direction, screen }))));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; direction: string; screen: string }> }): Promise<Metadata> {
  const { locale, direction, screen } = await params;
  const t = await getTranslations({ locale, namespace: 'gallery' });
  return { title: `${t(`directionNames.${direction}`)} · ${t(`screenNames.${screen}`)}` };
}

export default async function Page({ params }: { params: Promise<{ locale: string; direction: string; screen: string }> }) {
  const { locale, direction, screen } = await params;
  setRequestLocale(locale);
  return <DirectionView locale={locale as Locale} direction={direction as DirectionName} screen={screen as 'home' | 'course'} />;
}
