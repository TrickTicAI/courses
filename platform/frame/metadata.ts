import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { localeOf } from '../i18n';

/** `generateMetadata` for a page whose title and description live at `<namespace>.title` and `.description`. */
export function pageMetadata(namespace: string) {
  return async ({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> => {
    const t = await getTranslations({ locale: localeOf((await params).locale), namespace });
    return { title: t('title'), description: t('description') };
  };
}
export type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
