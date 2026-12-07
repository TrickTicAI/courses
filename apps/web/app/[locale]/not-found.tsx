import { getLocale, getTranslations } from 'next-intl/server';
import { art, NotFoundPage } from '@platform/ui';
import { localeOf } from '@/platform/i18n';
import { schoolBrand } from '@/platform/frame';

// Next includes the not-found boundary in the lesson player. Keep its chrome server-rendered.
export default async function NotFound() {
  const locale = localeOf(await getLocale());
  const [brand, t, nav] = await Promise.all([
    schoolBrand(locale),
    getTranslations({ locale, namespace: 'core.frame' }),
    getTranslations({ locale, namespace: 'ui.nav' }),
  ]);
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="flex h-15 items-center border-b border-line bg-surface px-4 sm:px-8">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:rounded-md focus:bg-surface focus:p-2">
          {nav('skip')}
        </a>
        <a href={brand.href} className="inline-flex min-w-0 items-center gap-2 rounded-md font-semibold text-fg">
          {brand.logo ? <img src={brand.logo} alt="" loading="lazy" className="size-8 rounded-md object-contain" /> : (
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-md bg-brand text-on-brand">{brand.name.trim().charAt(0)}</span>
          )}
          <span className="truncate">{brand.name}</span>
        </a>
      </header>
      <NotFoundPage art={art.search} title={t('notFoundTitle')} description={t('notFoundText')}
        action={<a href={brand.href} className="inline-flex min-h-10 items-center rounded-full bg-brand px-5 text-sm font-semibold text-on-brand hover:bg-brand-hover">{t('backHome')}</a>}
      />
      <footer className="border-t border-line bg-surface px-4 py-4 text-center text-xs text-fg-3">
        {t('rights', { name: brand.name, year: new Date().getFullYear() })}
      </footer>
    </div>
  );
}
