'use client';

import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Alert, Badge, Button, CodeBox, Field, FieldLabel, InfoTip, Ltr, Switch, toast } from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin, type ApiFailure } from '../../../platform/http/browser';

export type Locale = InterfaceLocale;
export type Patch = Parameters<ReturnType<typeof api>['api']['admin']['settings']['$patch']>[0]['json'];

/** How a section form behaves: on the settings page it saves and stays; in the wizard it saves and moves on. */
export interface SectionProps {
  /** The wizard's footer submits the form by this id; the form then shows no button of its own. */
  formId?: string;
  /** Where to go after a successful save (the wizard's next step). */
  next?: string;
}

export function useSave({ next }: SectionProps) {
  const router = useRouter();
  const t = useTranslations('settings.ui');
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  /** `stay` keeps the wizard on its step (the email step saves before it sends a test). */
  async function save(body: Patch, { stay }: { stay?: boolean } = {}) {
    setPending(true);
    setFailure(null);
    const result = await call(api(origin()).api.admin.settings.$patch({ json: body }));
    setPending(false);
    if (!result.ok) {
      setFailure(result);
      return false;
    }
    if (next && !stay) router.push(next);
    else if (stay) router.refresh();
    else {
      toast.success(t('saved'));
      router.refresh();
    }
    return true;
  }
  return { save, pending, failure, setFailure };
}

export function SettingsFailure({ failure }: { failure: ApiFailure | null }) {
  const t = useTranslations('accounts');
  if (!failure) return null;
  return (
    <Alert tone="danger" title={t.has('errors.' + failure.code) ? t('errors.' + failure.code) : t('errors.internal_error')}>
      {failure.requestId ? (
        <span className="text-xs">
          {t('ui.reference')} <Ltr>{failure.requestId}</Ltr>
        </span>
      ) : null}
    </Alert>
  );
}

/** The section's save button for its panel's footer, left out in the wizard where the footer submits. */
export function SaveActions({ formId, pending, label }: { formId?: string; pending: boolean; label?: string }) {
  const t = useTranslations('settings.ui');
  if (formId) return null;
  return (
    // On a phone the save button spans the form's foot rather than sitting alone at one side.
    <Button variant="primary" type="submit" disabled={pending} className="max-sm:w-full">
      {label ?? t('save')}
    </Button>
  );
}

/** A field's label with its ⓘ beside it; the explanation stays one click away instead of a helper line. */
export function Label({ children, info, optional }: { children: string; info?: React.ReactNode; optional?: string }) {
  return (
    <span className="flex min-h-6 items-center gap-1">
      <FieldLabel optional={optional}>{children}</FieldLabel>
      {info ? <InfoTip about={children}>{info}</InfoTip> : null}
    </span>
  );
}

/** An on/off setting: the label and its ⓘ at the start, the switch at the end, on one line at every width. */
export function SwitchLine({
  label,
  info,
  checked,
  onCheckedChange,
  disabled,
  extra,
  name,
}: {
  label: string;
  info?: React.ReactNode;
  checked: boolean;
  onCheckedChange?: (on: boolean) => void;
  disabled?: boolean;
  /** Something that belongs to the line, before the switch (a link to what it needs). */
  extra?: React.ReactNode;
  name?: string;
}) {
  return (
    <Field className="flex-row items-center gap-3">
      <span className="flex min-w-0 flex-1 items-center gap-1">
        <FieldLabel>{label}</FieldLabel>
        {info ? <InfoTip about={label}>{info}</InfoTip> : null}
      </span>
      {extra}
      <Switch name={name} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} aria-label={label} />
    </Field>
  );
}

/** Connected or not, said in words and colour. */
export function StatusBadge({ connected }: { connected: boolean }) {
  const t = useTranslations('settings.ui');
  return (
    <Badge tone={connected ? 'success' : 'neutral'} dot>
      {connected ? t('connected') : t('notConnected')}
    </Badge>
  );
}

/**
 * A read-only value to paste elsewhere (a webhook or redirect address): its label above, then the
 * value in a code box on one line (shortened in the middle when it does not fit, never broken) with
 * the copy button beside it at every width; the whole value is in its title and in the copy button.
 */
export function CopyValue({ label, value, hideLabel, info }: { label: string; value: string; hideLabel?: boolean; info?: React.ReactNode }) {
  const t = useTranslations('accounts.ui');
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId} className="flex w-full min-w-0 flex-col gap-2">
      <span className={hideLabel ? 'sr-only' : 'flex min-h-6 items-center gap-1 text-sm font-medium text-fg'}>
        <span id={labelId}>{label}</span>
        {info && !hideLabel ? <InfoTip about={label}>{info}</InfoTip> : null}
      </span>
      <CodeBox value={value} copyLabel={t('copy', { what: label })} copied={t('copied')} failed={t('copyFailed')} />
    </div>
  );
}
