'use client';

import * as React from 'react';
import { UiProvider } from '@platform/ui';
import { GalleryBrand } from '../../lib/gallery-state';
import { GalleryLink } from '../../lib/link';

export function Providers({ locale, children }: { locale: string; children: React.ReactNode }) {
  return (
    <UiProvider locale={locale} linkComponent={GalleryLink}>
      <GalleryBrand>{children}</GalleryBrand>
    </UiProvider>
  );
}
