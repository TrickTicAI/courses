'use client';

import type { FormEvent, ReactNode } from 'react';

/** Apply the header's choice without navigating away from a one-time link or an in-progress form. */
export function AuthThemeForm({ children }: { children: ReactNode }) {
  function changeTheme(event: FormEvent<HTMLDivElement>) {
    const trigger = (event.nativeEvent as SubmitEvent).submitter;
    if (!(trigger instanceof HTMLButtonElement)) return;
    const theme = trigger.value;
    if (theme !== 'dark' && theme !== 'light') return;

    event.preventDefault();
    document.cookie = `courses-theme=${theme}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.dataset.theme = theme;
  }

  return <div className="contents" onSubmit={changeTheme}>{children}</div>;
}
