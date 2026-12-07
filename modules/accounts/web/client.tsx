'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Check, Copy } from 'lucide-react';
import { Alert, Field, FieldLabel, IconButton, Input, Ltr, toast } from '@platform/ui';
import type { ApiFailure } from '../../../platform/http/browser';

/** The translated sentence for an API failure, with the request ID for support. */
export function useFailure() {
  const t = useTranslations('accounts');
  return {
    text: (failure: ApiFailure) =>
      t.has('errors.' + failure.code) ? t('errors.' + failure.code) : t('errors.internal_error'),
    reference: (failure: ApiFailure) => (failure.requestId ? t('ui.reference') + ' ' + failure.requestId : undefined),
  };
}

/** An inline error under a form, announced to screen readers. */
export function FailureAlert({ failure }: { failure: ApiFailure | null }) {
  const f = useFailure();
  const t = useTranslations('accounts.ui');
  if (!failure) return null;
  return (
    <Alert tone="danger" title={f.text(failure)}>
      {failure.requestId ? (
        <span className="text-xs">
          {t('reference')} <Ltr>{failure.requestId}</Ltr>
        </span>
      ) : null}
    </Alert>
  );
}

/** Toast an API failure (for actions whose result is not otherwise visible). */
export function useFailureToast() {
  const f = useFailure();
  return (failure: ApiFailure) => toast.error(f.text(failure), { description: f.reference(failure) });
}

/** The theme the root layout reads before the page paints. */
export function rememberTheme(theme: 'system' | 'light' | 'dark') {
  document.cookie = `courses-theme=${theme}; path=/; max-age=31536000; samesite=lax`;
  if (theme === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', theme);
}

/** A read-only value (a link or a code) with a copy button. */
export function CopyField({ label, value, description }: { label: string; value: string; description?: React.ReactNode }) {
  const t = useTranslations('accounts.ui');
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(t('copied'));
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t('copyFailed'));
    }
  }
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex items-center gap-2">
        <Input readOnly value={value} dir="ltr" className="num text-start" onFocus={(e) => e.currentTarget.select()} />
        <IconButton label={t('copy', { what: label })} onClick={copy} type="button">
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        </IconButton>
      </div>
      {description}
    </Field>
  );
}
