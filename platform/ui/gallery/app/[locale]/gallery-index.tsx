'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Card, CardHeader, Container, Cover, Field, FieldDescription, FieldLabel, Input, LinkButton, Section, UiLink, art } from '@platform/ui';
import type { Locale } from '../../lib/locales';
import { href, otherLocale } from '../../lib/frame-data';
import { BrandContext } from '../../lib/gallery-state';
import { ThemeSwitch } from '../../lib/chrome';
import { HydrationMark } from '../../lib/hydration-mark';
import { FRAMES, SCREENS, DIRECTIONS, GROUPS } from '../../lib/routes';

export function GalleryIndex({ locale }: { locale: Locale }) {
  const t = useTranslations('gallery');
  const [brand, setBrand] = React.useContext(BrandContext);
  const list = (items: readonly string[], base: string, names: (k: string) => string) => (
    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((key) => (
        <li key={key}>
          <UiLink
            href={href(locale, `${base}/${key}`)}
            className="flex h-12 items-center rounded-md border border-line bg-surface px-4 text-base font-medium text-fg outline-none hover:border-line-strong focus-visible:ring-2 focus-visible:ring-ring"
          >
            {names(key)}
          </UiLink>
        </li>
      ))}
    </ul>
  );
  return (
    <main id="main" className="min-h-dvh bg-canvas">
      <Container size="wide" className="flex flex-col gap-12 py-10">
        <header className="flex flex-wrap items-start justify-between gap-6">
          <div className="flex max-w-2xl flex-col gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
            <p className="text-md text-fg-2">{t('intro')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ThemeSwitch />
            <LinkButton variant="ghost" size="sm" href={href(otherLocale(locale), '')} lang={otherLocale(locale)}>
              {locale === 'en' ? 'עברית' : 'English'}
            </LinkButton>
          </div>
        </header>
        <Card className="max-w-xl p-5">
          <Field>
            <FieldLabel>{t('brand')}</FieldLabel>
            <div className="flex items-center gap-3">
              <input
                type="color"
                aria-label={t('brand')}
                value={brand ?? '#0f7b6c'}
                onChange={(e) => setBrand(e.target.value)}
                className="size-10 cursor-pointer rounded-md border border-line-strong bg-surface p-1"
              />
              <Input dir="ltr" value={brand ?? '#0f7b6c'} onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && setBrand(e.target.value)} className="num max-w-40" />
              <LinkButton variant="primary" href={href(locale, 'screens/home')}>
                {t('screenNames.home')}
              </LinkButton>
            </div>
            <FieldDescription>{t('brandHint')}</FieldDescription>
          </Field>
        </Card>
        <Section title={t('screens')}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {SCREENS.map((key, i) => (
              <Card key={key} interactive className="relative overflow-hidden">
                <Cover art={[art.book, art.video, art.quiz, art.payments, art.branding][i]} ratio="video" />
                <CardHeader
                  className="pb-5"
                  title={
                    <UiLink href={href(locale, `screens/${key}`)} className="outline-none after:absolute after:inset-0">
                      {t(`screenNames.${key}`)}
                    </UiLink>
                  }
                />
              </Card>
            ))}
          </div>
        </Section>
        <Section title={t('components')}>{list(GROUPS, 'components', (k) => t(`groups.${k}`))}</Section>
        <Section title={t('frames')}>{list(FRAMES, 'frames', (k) => t(`frameNames.${k}`))}</Section>
        <Section title={t('directions')}>
          <ul className="grid gap-2 sm:grid-cols-3">
            {DIRECTIONS.map((d) => (
              <li key={d} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4">
                <span className="text-base font-semibold">
                  {t(`directionNames.${d}`)} · <span className="font-normal text-fg-3">{d === 'daylight' ? t('chosen') : t('rejected')}</span>
                </span>
                <div className="flex gap-3 text-sm">
                  <UiLink className="text-brand-text underline underline-offset-4" href={href(locale, `directions/${d}/home`)}>
                    {t('screenNames.home')}
                  </UiLink>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      </Container>
      <HydrationMark />
    </main>
  );
}
