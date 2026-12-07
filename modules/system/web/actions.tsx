'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { RotateCcw } from 'lucide-react';
import { Button, Field, FieldLabel, Switch, toast } from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin } from '../../../platform/http/browser';

/** Queue a failed job again. */
export function SystemAction({ action }: { action: { id: string; name: string } }) {
  const t = useTranslations('system');
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await call(api(origin()).api.admin.system.retry.$post({ json: action }));
          if (!result.ok) toast.error(t('actionFailed'));
          else if (result.data.retried) toast.success(t('retried'));
          else toast.error(t('stale'));
          router.refresh();
        })
      }
    >
      <RotateCcw aria-hidden />
      {t('retry')}
    </Button>
  );
}

/** The daily check for new versions, on or off. */
export function UpdateSwitch({ enabled }: { enabled: boolean }) {
  const t = useTranslations('system');
  const router = useRouter();
  const [on, setOn] = useState(enabled);
  const [pending, start] = useTransition();
  return (
    <Field className="flex-row items-center gap-3">
      <FieldLabel className="min-w-0 flex-1">{t('autoChecks')}</FieldLabel>
      <Switch
        checked={on}
        disabled={pending}
        aria-label={t('autoChecks')}
        onCheckedChange={(next) =>
          start(async () => {
            setOn(next);
            const result = await call(api(origin()).api.admin.system.updates.$post({ json: { enabled: next } }));
            if (!result.ok) {
              setOn(!next);
              toast.error(t('actionFailed'));
            }
            router.refresh();
          })
        }
      />
    </Field>
  );
}
