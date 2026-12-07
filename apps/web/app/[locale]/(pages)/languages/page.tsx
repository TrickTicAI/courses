import { getTranslations } from 'next-intl/server';
import { Check, ChevronRight } from 'lucide-react';
import { Container, PageHeader, art, cn } from '@platform/ui';
import { PublicFrame } from '@/platform/frame/public';
import { one, type PageProps } from '@/platform/frame';
import { getSetting } from '@/platform/settings';
import { localeOf } from '@/platform/i18n';
import { pageLanguagesForPath } from '@/modules/pages';
import { languageName } from '@/platform/i18n/locales';
export async function generateMetadata({ params }: PageProps) {
  const t = await getTranslations({
    locale: localeOf((await params).locale),
    namespace: 'settings.region',
  });
  return { title: t('enabled') };
}
export default async function Languages({ params, searchParams }: PageProps) {
  const locale = localeOf((await params).locale),
    requested = one((await searchParams).next) ?? '';
  const path =
    requested.startsWith('/') && !requested.startsWith('//') && !requested.includes('\\')
      ? requested
      : '';
  const [t, enabled] = await Promise.all([
    getTranslations({ locale, namespace: 'settings.region' }),
    getSetting('settings.languages'),
  ]);
  const available = await pageLanguagesForPath(path, enabled);
  return (
    <PublicFrame locale={locale} path="/languages">
      <Container className="flex flex-col gap-5 py-6 sm:py-8">
        <PageHeader icon={<img src={art.globe} alt="" className="size-7 object-contain" />} title={t('enabled')} />
        {/* One tile per language, in the same grid as the catalogue's cards. */}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {enabled.map((language) => {
            const current = language === locale;
            return (
              <li key={language} className="min-w-0">
                <a
                  lang={language}
                  hrefLang={language}
                  href={'/' + language + (available.includes(language) ? path : '')}
                  aria-current={current ? 'true' : undefined}
                  className={cn(
                    'flex min-h-14 items-center justify-between gap-3 rounded-lg bg-surface px-4 text-md font-semibold text-fg shadow-card outline-none',
                    'hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring',
                    // Inside the tile, so the chosen one is the same size as the others.
                    current && 'ring-2 ring-brand ring-inset',
                  )}
                >
                  <bdi className="min-w-0 truncate">{languageName(language, language)}</bdi>
                  {current
                    ? <Check aria-hidden className="size-5 shrink-0 text-brand-text" />
                    : <ChevronRight aria-hidden className="icon-dir size-5 shrink-0 text-fg-3" />}
                </a>
              </li>
            );
          })}
        </ul>
      </Container>
    </PublicFrame>
  );
}
