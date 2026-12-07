'use client';

import * as React from 'react';
import './public.css';
import { loadAccountMenu } from './account-menu-lazy';

type Session = { user?: { id: string; name: string; email: string; role?: string | null; banned?: boolean | null } } | null;

/**
 * Whether this browser is signed in, asked after the page loads so public
 * pages are the same for everyone and can be served from cache. A busy server
 * (rate limit, restart) is asked again before the corner falls back to sign-in.
 */
function useSession() {
  const [session, setSession] = React.useState<Session | undefined>(undefined);
  React.useEffect(() => {
    let live = true;
    const load = async (attempt: number): Promise<void> => {
      const response = await fetch('/api/auth/get-session', { credentials: 'same-origin' }).catch(() => null);
      if (!live) return;
      if (response?.ok) {
        const data = (await response.json().catch(() => null)) as Session;
        const user = data?.user && !data.user.banned ? data : null;
        // Most visitors are signed out; the menu's code is fetched only for someone signed in.
        if (user) await loadAccountMenu().catch(() => undefined);
        if (live) setSession(user);
      } else if (attempt < 4) window.setTimeout(() => void load(attempt + 1), 500 * 2 ** attempt);
      else setSession(null);
    };
    void load(0);
    return () => {
      live = false;
    };
  }, []);
  return session;
}

const OUTSIDE = Symbol('outside a public page');
const SessionContext = React.createContext<Session | undefined | typeof OUTSIDE>(OUTSIDE);

/**
 * The public page's one session lookup, for other parts of the page (the course page's purchase
 * box): undefined while loading, null when signed out, or `false` outside a public page.
 */
export function usePublicSession(): Session | undefined | false {
  const value = React.useContext(SessionContext);
  return value === OUTSIDE ? false : value;
}

/** Shares one session lookup between the header corner and the phone menu. */
export function PublicSession({ children }: { children: React.ReactNode }) {
  return <SessionContext.Provider value={useSession()}>{children}</SessionContext.Provider>;
}

/** Shown only to a signed-in visitor (a learner's way back), once the session is known. */
export function MembersOnly({ children }: { children: React.ReactNode }) {
  const shared = usePublicSession();
  const session = shared === false ? undefined : shared;
  return session?.user ? <>{children}</> : null;
}

/** Shown only to a visitor who is not signed in, once the session is known. */
export function VisitorsOnly({ children }: { children: React.ReactNode }) {
  const shared = usePublicSession();
  const session = shared === false ? undefined : shared;
  // `null` is a known visitor; `undefined` is still asking.
  return session !== undefined && !session?.user ? <>{children}</> : null;
}

