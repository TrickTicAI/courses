'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { ChevronLeft } from 'lucide-react';
import { Container, LinkButton, Tab, Tabs, TabsList, UiLink } from '@platform/ui';
import type { Locale } from './locales';
import { href, otherLocale } from './frame-data';

function ThemeSwitch() {
  const t = useTranslations('gallery');
  const [theme, setTheme] = React.useState('system');
  React.useEffect(() => setTheme(document.documentElement.getAttribute('data-theme') ?? 'system'), []);
  return (
    <Tabs
      value={theme}
      onValueChange={(value) => {
        const v = String(value);
        setTheme(v);
        document.documentElement.setAttribute('data-theme', v);
        localStorage.setItem('gallery-theme', v);
      }}
    >
      <TabsList aria-label={t('theme')}>
        <Tab value="light">{t('light')}</Tab>
        <Tab value="dark">{t('dark')}</Tab>
        <Tab value="system">{t('system')}</Tab>
      </TabsList>
    </Tabs>
  );
}

/** The gallery's own top bar on catalogue pages (never on the example screens). */
export function GalleryChrome({ locale, path, title, children }: { locale: Locale; path: string; title: string; children: React.ReactNode }) {
  const t = useTranslations('gallery');
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="sticky top-0 z-40 border-b border-line bg-surface">
        <Container size="wide" className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 py-2">
          <UiLink href={href(locale, '')} className="inline-flex items-center gap-1 rounded-full py-1.5 pe-3 ps-1.5 text-base font-medium text-fg-2 hover:bg-surface-2 hover:text-fg">
            <ChevronLeft aria-hidden className="icon-dir size-4" />
            {t('back')}
          </UiLink>
          <div className="ms-auto flex flex-wrap items-center gap-2">
            <ThemeSwitch />
            <LinkButton variant="ghost" size="sm" href={href(otherLocale(locale), path)} lang={otherLocale(locale)}>
              {locale === 'en' ? 'עברית' : 'English'}
            </LinkButton>
          </div>
        </Container>
      </header>
      <main id="main">
        <Container size="wide" className="flex flex-col gap-8 py-8">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <div className="flex flex-col gap-8">{children}</div>
        </Container>
      </main>
    </div>
  );
}

export { ThemeSwitch };
