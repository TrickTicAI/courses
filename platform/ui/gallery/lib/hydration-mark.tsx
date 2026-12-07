'use client';

import * as React from 'react';

/**
 * Rendered last inside each page, so its effect runs only after the page
 * segment itself has hydrated (Next hydrates the layout and the page
 * separately). Browser tests wait for it before they touch the page.
 */
export function HydrationMark() {
  React.useEffect(() => {
    document.documentElement.dataset.hydrated = 'true';
  }, []);
  return null;
}
