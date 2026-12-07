'use client';

import * as React from 'react';
import { Skeleton } from '@platform/ui';
import type { AccountMenuProps } from './account-menu';

/**
 * The account menu with its popup machinery split out of every page's first load. Server
 * rendering still sends the real trigger; the browser fetches the menu's code after the page.
 */
export const loadAccountMenu = () => import('./account-menu');
const Menu = React.lazy(() => loadAccountMenu().then((m) => ({ default: m.AccountMenu })));

export function LazyAccountMenu(props: AccountMenuProps) {
  return (
    <React.Suspense fallback={<Skeleton className="h-8 w-20 rounded-full" />}>
      <Menu {...props} />
    </React.Suspense>
  );
}
