'use client';

import * as React from 'react';
import Link from 'next/link';
import { UiProvider, type UiStrings } from '@platform/ui';

/** The design system's provider with the app's Link, so shared pieces navigate client-side. */
export function AppUiProvider({ locale, strings, children }: { locale: string; strings: UiStrings; children: React.ReactNode }) {
  // Marks the page interactive; browser tests wait for it before typing into forms.
  React.useEffect(() => {
    const root = document.documentElement;
    // Next mounts the locale layout on the client for a missing page, skipping the head script.
    const theme = !root.dataset.theme && document.cookie.match(/(?:^|; )courses-theme=(light|dark)(?:;|$)/)?.[1];
    if (theme) root.dataset.theme = theme;
    root.dataset.hydrated = '';
  }, []);
  return (
    <UiProvider locale={locale} strings={strings} linkComponent={Link}>
      {children}
    </UiProvider>
  );
}
