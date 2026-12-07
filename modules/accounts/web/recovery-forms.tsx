'use client';

import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, Button, Field, FieldDescription, FieldError, FieldLabel, Form, Input, LinkButton, Ltr } from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin, type ApiFailure } from '../../../platform/http/browser';
import { FailureAlert } from './client';

type Locale = InterfaceLocale;

export function ForgotForm({ locale }: { locale: Locale }) {
  const t = useTranslations('accounts.forgot');
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email')).trim();
    setPending(true);
    setFailure(null);
    const result = await call(api(origin()).api.accounts['request-reset'].$post({ json: { email, locale } }));
    setPending(false);
    if (result.ok) setSentTo(email);
    else setFailure(result);
  }
  if (sentTo)
    return (
      <Alert tone="success" title={t('sentTitle')}>
        {t.rich('sentText', { email: () => <Ltr>{sentTo}</Ltr> })}
      </Alert>
    );
  return (
    <Form method="post" onSubmit={submit} className="gap-4">
      <Field>
        <FieldLabel>{t('email')}</FieldLabel>
        <Input name="email" type="email" required dir="ltr" autoComplete="email" className="text-start rtl:text-end" />
        <FieldError match="valueMissing">{t('emailMissing')}</FieldError>
        <FieldError match="typeMismatch">{t('emailInvalid')}</FieldError>
      </Field>
      <FailureAlert failure={failure} />
      <Button variant="primary" block type="submit" disabled={pending}>
        {t('submit')}
      </Button>
    </Form>
  );
}

export function ResetForm({ locale, token }: { locale: Locale; token: string }) {
  const t = useTranslations('accounts.reset');
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [done, setDone] = useState(false);
  // Keep the one-time token out of the address bar, history and referrers once the page has it.
  useEffect(() => window.history.replaceState(null, '', window.location.pathname), []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const newPassword = String(data.get('password'));
    if (newPassword !== String(data.get('confirm'))) return setMismatch(true);
    setMismatch(false);
    setPending(true);
    setFailure(null);
    const result = await call(api(origin()).api.accounts.reset.$post({ json: { token, newPassword, locale } }));
    setPending(false);
    if (result.ok) setDone(true);
    else setFailure(result);
  }
  if (done)
    return (
      <Alert
        tone="success"
        title={t('doneTitle')}
        action={
          <LinkButton variant="primary" href={`/${locale}/sign-in`}>
            {t('signIn')}
          </LinkButton>
        }
      >
        {t('doneText')}
      </Alert>
    );
  return (
    <Form method="post" onSubmit={submit} onChange={() => setMismatch(false)} className="gap-4">
      <Field>
        <FieldLabel>{t('password')}</FieldLabel>
        <Input name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
        <FieldDescription>{t('passwordHint')}</FieldDescription>
        <FieldError match="valueMissing">{t('passwordMissing')}</FieldError>
        <FieldError match="tooShort">{t('passwordShort')}</FieldError>
      </Field>
      <Field invalid={mismatch}>
        <FieldLabel>{t('confirm')}</FieldLabel>
        <Input name="confirm" type="password" required autoComplete="new-password" />
        <FieldError match={mismatch}>{t('mismatch')}</FieldError>
      </Field>
      <FailureAlert failure={failure} />
      <Button variant="primary" block type="submit" disabled={pending}>
        {t('submit')}
      </Button>
    </Form>
  );
}
