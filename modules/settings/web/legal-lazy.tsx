'use client';

import * as React from 'react';
import { Skeleton } from '@platform/ui';
import type { LegalSection as Section } from './legal-editor';

// The rich-text editor is large and only this tab needs it: keep it out of the settings page's first load.
const Editor = React.lazy(() => import('./legal-editor').then((m) => ({ default: m.LegalSection })));

export function LazyLegalSection(props: React.ComponentProps<typeof Section>) {
  return (
    <React.Suspense fallback={<Skeleton className="h-96 w-full rounded-lg" />}>
      <Editor {...props} />
    </React.Suspense>
  );
}
