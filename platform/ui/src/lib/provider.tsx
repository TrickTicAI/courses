'use client';

import * as React from 'react';
import { DirectionProvider } from '@base-ui/react/direction-provider';
import { Tooltip } from '@base-ui/react/tooltip';
import { UiStringsContext, uiStringsFor, type UiStrings } from './strings';
import { Toaster } from '../components/toast';
import { LinkContext, type LinkComponent } from './link';
import { directionFor, type Direction } from './direction';


/**
 * Mount once in the root layout, inside <html lang dir>. It gives every
 * component the page's direction (menus, sliders and arrow keys follow it),
 * the design system's own words in the page's language, tooltips' shared
 * delay and the toast region.
 */
export function UiProvider({
  locale,
  dir,
  strings,
  linkComponent = 'a',
  children,
}: {
  locale: string;
  dir?: Direction;
  strings?: Partial<UiStrings>;
  /** The app's localized Link; plain <a> when left out. */
  linkComponent?: LinkComponent;
  children: React.ReactNode;
}) {
  const direction = dir ?? directionFor(locale);
  const value = React.useMemo(() => ({ ...uiStringsFor(locale), ...strings }) as UiStrings, [locale, strings]);
  return (
    <DirectionProvider direction={direction}>
      <UiStringsContext.Provider value={value}>
        <LinkContext.Provider value={linkComponent}>
          <Tooltip.Provider delay={400}>
            {children}
            <Toaster closeLabel={value.toast.close} />
          </Tooltip.Provider>
        </LinkContext.Provider>
      </UiStringsContext.Provider>
    </DirectionProvider>
  );
}
