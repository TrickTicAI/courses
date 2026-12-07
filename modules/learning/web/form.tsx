'use client';
import { useState, type ReactNode, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import {
  Alert,
  Button,
  Checkbox,
  Field,
  FieldInline,
  FieldLabel,
  Input,
  Textarea,
  toast,
} from '@platform/ui';
export function TextField({
  name,
  label,
  area = false,
  ...props
}: {
  name: string;
  label: string;
  area?: boolean;
  type?: string;
  defaultValue?: string | number;
  required?: boolean;
  min?: number;
  max?: number;
  maxLength?: number;
  multiple?: boolean;
}) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      {area ? (
        <Textarea name={name} {...props} defaultValue={props.defaultValue} />
      ) : (
        <Input name={name} {...props} />
      )}
    </Field>
  );
}
export function Toggle({
  name,
  label,
  initial,
  value,
}: {
  name: string;
  label: string;
  initial?: boolean;
  value?: string;
}) {
  return (
    <FieldInline>
      <Checkbox name={name} value={value ?? 'on'} defaultChecked={initial} />
      <FieldLabel>{label}</FieldLabel>
    </FieldInline>
  );
}
export const str = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
export function SaveForm({
  path,
  payload,
  label,
  children,
  danger = false,
  clear = false,
  secondary = false,
}: {
  path: string;
  payload: (f: FormData) => unknown | Promise<unknown>;
  label: string;
  children?: ReactNode;
  danger?: boolean;
  clear?: boolean;
  secondary?: boolean;
}) {
  const t = useTranslations('learning');
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const data = await payload(new FormData(form));
      const response = await fetch('/api/' + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!response.ok) throw Error('failedSave');
      if (clear) form.reset();
      router.refresh();
      toast.success(t('saved'));
    } catch (e) {
      const code =
        e instanceof Error && ['fileLimit', 'requiredFile'].includes(e.message)
          ? e.message
          : 'failedSave';
      setError(t(code));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="flex w-full flex-col items-start gap-3 [&>[data-slot=field]]:w-full"
      onSubmit={send}
    >
      {children}
      {error ? <Alert tone="danger" title={error} /> : null}
      <Button
        type="submit"
        variant={danger ? 'danger-ghost' : secondary ? 'secondary' : 'primary'}
        disabled={busy}
      >
        {label}
      </Button>
    </form>
  );
}
export function Action({
  path,
  data,
  label,
  danger = false,
}: {
  path: string;
  data: Record<string, unknown>;
  label: string;
  danger?: boolean;
}) {
  return <SaveForm path={path} payload={() => data} label={label} danger={danger} secondary />;
}
