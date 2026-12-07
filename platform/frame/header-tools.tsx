import { Fragment, type ComponentType, type ReactNode } from 'react';
import { Globe, Moon, Search, Sun } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { InterfaceLocale } from '../i18n/locales';

const iconControl = 'size-9 shrink-0 items-center justify-center rounded-md text-fg-2 outline-none hover:bg-surface-2 hover:text-fg focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-11';

type ThemeProps = {
  locale: InterfaceLocale;
  path: string;
  themeFormWrapper?: ComponentType<{ children: ReactNode }>;
};

export async function ThemeSwitch({ locale, path, themeFormWrapper: Wrapper = Fragment, inMenu = false }: ThemeProps & { inMenu?: boolean }) {
  const t = await getTranslations({ locale, namespace: 'core.frame' });
  const control = inMenu ? 'w-full items-center justify-center gap-2 rounded-md py-2 text-sm font-semibold hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring' : iconControl;
  return (
    <Wrapper>
      <form method="post" action="/theme" className={inMenu ? undefined : 'max-md:group-data-[menu=true]/public:hidden'}>
        <input type="hidden" name="next" value={'/' + locale + path} />
        {(['dark', 'light'] as const).map((theme) => {
          const Icon = theme === 'dark' ? Moon : Sun;
          const label = t(theme === 'dark' ? 'switchToDark' : 'switchToLight');
          return (
            <button key={theme} type="submit" name="theme" value={theme} title={label} aria-label={label}
              className={`${control} ${theme === 'dark' ? 'inline-flex dark:hidden' : 'hidden dark:inline-flex'}`}>
              <Icon aria-hidden className="size-4" />
              {inMenu ? label : null}
            </button>
          );
        })}
      </form>
    </Wrapper>
  );
}

export async function HeaderTools({ locale, path, language, compact = false, showLanguageName = false, search = 'pill', languageNameAt = 'md', themeFormWrapper }: ThemeProps & {
  language?: { href: string; lang: string; label: string };
  compact?: boolean;
  showLanguageName?: boolean;
  /**
   * The learner's header keeps the search to its icon, so their five places fit one line. The
   * public header's pill is for visitors: signed in there, it is the same icon as everywhere else.
   */
  search?: 'pill' | 'icon';
  /** From which width the language's name shows beside the globe. */
  languageNameAt?: 'md' | 'xl';
}) {
  const t = await getTranslations({ locale, namespace: 'courses.catalogue' });
  return (
    <>
      {!compact && path !== '/courses' ? (
        <a href={`/${locale}/courses#catalogue-search`} aria-label={t('search')} title={t('search')}
          className={`${iconControl} hidden sm:inline-flex ${search === 'pill' ? 'xl:group-data-[menu=true]/public:w-52 xl:group-data-[menu=true]/public:justify-start xl:group-data-[menu=true]/public:gap-2 xl:group-data-[menu=true]/public:bg-surface-2 xl:group-data-[menu=true]/public:px-3' : ''}`}>
          <Search aria-hidden className="size-4" />
          {search === 'pill' ? <span className="hidden truncate text-sm xl:group-data-[menu=true]/public:inline">{t('search')}</span> : null}
        </a>
      ) : null}
      {language ? (
        <a href={language.href} lang={language.lang} title={language.label} aria-label={language.label}
          className={`${iconControl} ${compact ? 'inline-flex' : 'hidden sm:inline-flex'} ${showLanguageName ? (languageNameAt === 'xl' ? 'xl:w-auto xl:min-w-fit xl:gap-1.5 xl:px-2' : 'max-md:group-data-[menu=true]/public:hidden md:w-auto md:min-w-fit md:gap-1.5 md:px-2') : ''}`}>
          <Globe aria-hidden className="size-4" />
          {showLanguageName ? <span className={`hidden text-sm font-medium ${languageNameAt === 'xl' ? 'xl:inline' : 'md:inline'}`}>{language.label}</span> : null}
        </a>
      ) : null}
      <ThemeSwitch locale={locale} path={path} themeFormWrapper={themeFormWrapper} />
    </>
  );
}
