'use client';

import { useTranslations } from 'next-intl';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { Spinner } from '@platform/ui';
import type { SaveState } from './curriculum-store';

/** "Saving…", "All changes saved" or "Not saved", announced politely. */
export function SaveStatus({ state, onRetry }: { state: SaveState; onRetry?: () => void }) {
  const t = useTranslations('courses.admin.lessonEditor');
  return (
    <span role="status" aria-live="polite" className="inline-flex items-center gap-1.5 text-sm text-fg-3">
      {state === 'saving' ? (
        <>
          <Spinner label={t('saving')} />
          {t('saving')}
        </>
      ) : state === 'saved' ? (
        <>
          <CircleCheck aria-hidden className="size-4 text-success" />
          {t('saved')}
        </>
      ) : state === 'failed' ? (
        <>
          <CircleAlert aria-hidden className="size-4 text-danger" />
          <span className="text-danger">{t('failed')}</span>
          {onRetry ? (
            <button type="button" onClick={onRetry} className="rounded-xs text-brand-text underline outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {t('retry')}
            </button>
          ) : null}
        </>
      ) : (
        t('autosave')
      )}
    </span>
  );
}
