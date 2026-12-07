import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { locales, type Locale } from '../../../../lib/locales';
import { GROUPS, type Group } from '../../../../lib/routes';
import { GroupPage } from './group-page';

export function generateStaticParams() {
  return locales.flatMap((locale) => GROUPS.map((group) => ({ locale, group })));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; group: string }> }): Promise<Metadata> {
  const { locale, group } = await params;
  const t = await getTranslations({ locale, namespace: 'gallery' });
  return { title: t(`groups.${group}`) };
}

export default async function Page({ params }: { params: Promise<{ locale: string; group: string }> }) {
  const { locale, group } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'gallery' });
  return <GroupPage locale={locale as Locale} group={group as Group} title={t(`groups.${group}`)} />;
}
