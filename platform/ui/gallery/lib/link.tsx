'use client';

import NextLink from 'next/link';
import * as React from 'react';

/** The gallery's Link for the design system: next/link with prefetch off (static export). */
export const GalleryLink = React.forwardRef<HTMLAnchorElement, React.ComponentProps<'a'> & { href: string }>(function GalleryLink(
  { href, ...props },
  ref,
) {
  if (href.startsWith('#') || /^https?:/.test(href)) return <a ref={ref} href={href} {...props} />;
  return <NextLink ref={ref} href={href} prefetch={false} {...props} />;
});
