'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button, Alert } from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin } from '../../../platform/http/browser';
export function UnsubscribeButton({ token }: { token: string }) {
  const t = useTranslations('broadcasts');
  const [state, set] = useState<'ready' | 'busy' | 'done' | 'failed'>('ready');
  if (state === 'done') return <Alert tone="success" title={t('unsubscribed')} />;
  return (
    <>
      {state === 'failed' && <Alert tone="danger" title={t('invalid')} />}
      <Button
        variant="danger"
        block
        disabled={state === 'busy'}
        onClick={async () => {
          set('busy');
          const r = await call(api(origin()).api.broadcasts.unsubscribe.$post({ json: { token } }));
          set(r.ok ? 'done' : 'failed');
        }}
      >
        {t('confirm')}
      </Button>
    </>
  );
}
