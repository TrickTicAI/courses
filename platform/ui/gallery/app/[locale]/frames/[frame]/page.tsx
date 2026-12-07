import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { locales, type Locale } from '../../../../lib/locales';
import { FRAMES, type Frame } from '../../../../lib/routes';
import { FrameView } from '../../../../screens/views';

export function generateStaticParams() {
  return locales.flatMap((locale) => FRAMES.map((frame) => ({ locale, frame })));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; frame: string }> }): Promise<Metadata> {
  const { locale, frame } = await params;
  const t = await getTranslations({ locale, namespace: 'gallery' });
  return { title: t(`frameNames.${frame}`) };
}

export default async function Page({ params }: { params: Promise<{ locale: string; frame: string }> }) {
  const { locale, frame } = await params;
  setRequestLocale(locale);
  return <FrameView locale={locale as Locale} frame={frame as Frame} />;
}
