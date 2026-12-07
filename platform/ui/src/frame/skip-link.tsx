'use client';

import { useUiStrings } from '../lib/strings';

// Its own file so a page that only needs this link (the lesson player) does not load the frames' menus.

/** "Skip to content": first focusable thing on every page. */
export function SkipLink({ target = 'main' }: { target?: string }) {
  const t = useUiStrings();
  return (
    <a
      href={`#${target}`}
      className="sr-only z-[60] rounded-full bg-brand px-4 py-2 text-on-brand focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
    >
      {t.nav.skip}
    </a>
  );
}
