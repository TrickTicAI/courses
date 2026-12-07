'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { FieldInline, FieldLabel, Switch, toast } from '@platform/ui';
import { call } from '../lib/client';
export function Watermark({ courseId }: { courseId: string }) {
  const t = useTranslations('video');
  const [value, set] = useState<boolean | null>(null);
  const [saving, busy] = useState(false);
  const path = '/api/admin/video/course/' + courseId;
  useEffect(() => {
    void call<{ watermark: boolean }>('GET', path)
      .then((r) => set(r.watermark))
      .catch(() => toast.error(t('editFailed')));
  }, [path, t]);
  return (
    <FieldInline className="items-center justify-between gap-3">
      <FieldLabel>{t('watermark')}</FieldLabel>
      <Switch
        checked={!!value}
        disabled={value === null || saving}
        onCheckedChange={(v) => {
          busy(true);
          void call('PUT', path, { watermark: v })
            .then(() => set(v))
            .catch(() => toast.error(t('editFailed')))
            .finally(() => busy(false));
        }}
      />
    </FieldInline>
  );
}
