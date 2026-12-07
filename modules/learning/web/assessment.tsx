'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  Alert,
  Button,
  Field,
  FieldLabel,
  Input,
  Radio,
  RadioGroup,
  Textarea,
} from '@platform/ui';
import { str } from './form';
import { useSend } from './owner-kit';
import type { Submission } from './assignment';

/** The reviewer's answer to a submission: feedback, passed or another attempt, and a score. */
export function Assessment({ entry, onDone }: { entry: Submission; onDone?: () => void }) {
  const t = useTranslations('learning');
  const send = useSend();
  const [state, setState] = React.useState('passed');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const resultId = React.useId();
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const f = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    const ok = await send('assignments/assess', {
      id: entry.id,
      assessment: {
        passed: state === 'passed',
        feedback: str(f, 'feedback'),
        score: str(f, 'score') ? Number(str(f, 'score')) : null,
      },
    });
    setBusy(false);
    if (ok) onDone?.();
    else setError(t('failedSave'));
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field>
        <FieldLabel>{t('feedback')}</FieldLabel>
        <Textarea name="feedback" required rows={4} maxLength={8000} />
      </Field>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span id={resultId} className="text-sm font-medium text-fg">
            {t('result')}
          </span>
          <RadioGroup
            aria-labelledby={resultId}
            value={state}
            onValueChange={(v) => setState(String(v))}
            className="flex flex-wrap gap-x-5 gap-y-2"
          >
            {['passed', 'failed'].map((v) => (
              <label key={v} className="flex min-h-9 items-center gap-2 text-base text-fg">
                <Radio value={v} aria-label={t(v)} />
                {t(v)}
              </label>
            ))}
          </RadioGroup>
        </div>
        <Field>
          <FieldLabel>{t('score')}</FieldLabel>
          <Input name="score" type="number" min={0} max={100} className="num w-24" />
        </Field>
      </div>
      {error ? <Alert tone="danger" title={error} /> : null}
      <Button type="submit" variant="primary" size="lg" block disabled={busy}>
        {t('assess')}
      </Button>
    </form>
  );
}
