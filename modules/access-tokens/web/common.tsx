'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Ellipsis } from 'lucide-react';
import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  Field,
  FieldLabel,
  Input,
  toast,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin } from '../../../platform/http/browser';
export const client = () => api(origin()).api.admin;
export async function data<
  R extends { json(): Promise<unknown>; ok: boolean; status: number; headers: Headers },
>(res: Promise<R>) {
  const result = await call(res);
  if (!result.ok) throw Error(result.code);
  return result.data;
}
export function useAction() {
  const t = useTranslations('access-tokens'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function run(action: () => Promise<void>) {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      setError(
        t(
          code === 'forbidden'
            ? 'denied'
            : code === 'provider_failed'
              ? 'failed'
              : code === 'invalid_input' || code === 'invalid_address'
                ? 'bad'
                : 'error',
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return { run, busy, feedback: error ? <Alert tone="danger" title={error} /> : null };
}

/** A row's actions behind ⋯ at its end. */
export function RowMenu({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="plain" size="icon-sm" aria-label={label} />}>
        <Ellipsis aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A signing secret or token, shown once right after it is made. */
export function Secret({ value, close }: { value: string; close: () => void }) {
  const t = useTranslations('access-tokens');
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('once')}</DialogTitle>
          <DialogDescription>{t('onceText')}</DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel>{t('secret')}</FieldLabel>
          <Input dir="ltr" readOnly value={value} className="num text-start" onFocus={(e) => e.target.select()} />
        </Field>
        <DialogFooter>
          <Button
            variant="primary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(value);
                toast.success(t('copied'));
                close();
              } catch {
                toast.error(t('error'));
              }
            }}
          >
            {t('copy')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
