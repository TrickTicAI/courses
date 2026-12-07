'use client';

import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { useState } from 'react';
import { Button } from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin } from '../../../platform/http/browser';
import { useFailureToast } from './client';

export function AuthDivider({ label }: { label: string }) {
  return (
    <div role="separator" aria-label={label} className="flex items-center gap-3 text-xs font-medium tracking-wide text-fg-3 uppercase">
      <span className="h-px flex-1 bg-line" />
      {label}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

/** Starts Google sign-in; shown only when the owner has configured Google. */
export function GoogleButton({ locale, label }: { locale: InterfaceLocale; label: string }) {
  const [pending, setPending] = useState(false);
  const showFailure = useFailureToast();
  async function start() {
    setPending(true);
    const result = await call(api(origin()).api.accounts.google.$post({ json: { locale } }));
    if (result.ok) return window.location.assign(result.data.url);
    setPending(false);
    showFailure(result);
  }
  return (
    <Button variant="secondary" className="border border-line-field shadow-none" block type="button" onClick={start} disabled={pending}>
      <svg aria-hidden viewBox="0 0 24 24" className="size-4.5">
        {/* design-tokens-ignore: Google's own mark colours */}
        <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8Z" />
        {/* design-tokens-ignore: Google's own mark colours */}
        <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z" />
        {/* design-tokens-ignore: Google's own mark colours */}
        <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
        {/* design-tokens-ignore: Google's own mark colours */}
        <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z" />
      </svg>
      {label}
    </Button>
  );
}
