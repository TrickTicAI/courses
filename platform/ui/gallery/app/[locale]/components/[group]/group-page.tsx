'use client';

import { GalleryChrome } from '../../../../lib/chrome';
import { HydrationMark } from '../../../../lib/hydration-mark';
import type { Locale } from '../../../../lib/locales';
import { ComponentGroup, type Group } from '../../../../screens/components';

export function GroupPage({ locale, group, title }: { locale: Locale; group: Group; title: string }) {
  return (
    <GalleryChrome locale={locale} path={`components/${group}`} title={title}>
      <ComponentGroup group={group} locale={locale} />
      <HydrationMark />
    </GalleryChrome>
  );
}
