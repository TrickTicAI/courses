import { getTranslations } from 'next-intl/server';
import type { InterfaceLocale } from '../../../platform/i18n/locales';
import { getSetting } from '../../../platform/settings';
import type { PageDocument } from '../model';

/** Start a first home-page edit with the school's existing copy and course links. */
export async function defaultHomeDraft(locale: InterfaceLocale): Promise<PageDocument> {
  const [t, name] = await Promise.all([
    getTranslations({ locale, namespace: 'courses.home' }),
    getSetting('site.name'),
  ]);
  const section = (
    kind: PageDocument['sections'][number]['kind'],
    heading: string,
    text: string,
    label = '',
    url = '',
  ) => ({ id: crypto.randomUUID(), kind, heading, text, label, url });
  return {
    title: t('title', { name }),
    description: t('description', { name }),
    searchTitle: name,
    sections: [
      section('hero', t('eyebrow'), t('text')),
      section('courses', t('coursesTitle'), t('coursesText')),
      section('cta', t('ctaTitle'), t('ctaText'), t('browse'), '/' + locale + '/courses'),
    ],
  };
}
