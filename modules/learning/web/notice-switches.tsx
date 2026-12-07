'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { FieldInline, FieldLabel, Switch, toast } from '@platform/ui';

/** One kind of notification the learner can turn off; the change saves as soon as it is made. */
export function NoticeSwitch({ kind, label, enabled }: { kind: string; label: string; enabled: boolean }) {
  const t = useTranslations('learning');
  const [on, setOn] = useState(enabled);
  const [busy, setBusy] = useState(false);
  async function change(next: boolean) {
    setOn(next);
    setBusy(true);
    try {
      const response = await fetch('/api/notifications/preference', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind, enabled: next }),
      });
      if (!response.ok) throw Error('failedSave');
      toast.success(t('saved'));
    } catch {
      setOn(!next);
      toast.error(t('preferenceFailed'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <FieldInline className="flex min-h-11 items-center justify-between gap-4 border-b border-line py-2 last:border-b-0">
      <FieldLabel className="text-base font-normal text-fg">{label}</FieldLabel>
      <Switch checked={on} onCheckedChange={change} disabled={busy} />
    </FieldInline>
  );
}
