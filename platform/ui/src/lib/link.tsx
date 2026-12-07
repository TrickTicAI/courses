'use client';

import * as React from 'react';

/**
 * The element every design-system link renders as. <UiProvider linkComponent>
 * sets it to the app's localized Link (next-intl's createNavigation Link), so
 * headers, menus, breadcrumbs and pagination navigate without a full reload.
 */
export type LinkComponent = React.ElementType<React.ComponentProps<'a'> & { href: string }>;

export const LinkContext = React.createContext<LinkComponent>('a');

export function UiLink(props: React.ComponentProps<'a'> & { href: string }) {
  const Component = React.useContext(LinkContext);
  return <Component {...props} />;
}

/** The app's Link as a render element, for Base UI `render` props. */
export function useLinkElement() {
  const Component = React.useContext(LinkContext);
  return React.useCallback((href: string) => <Component href={href} />, [Component]);
}
