'use client';

import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Alert, Badge, Button, Field, FieldDescription, FieldError, FieldLabel, Form, Input, Ltr, toast } from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin, type ApiFailure } from '../../../platform/http/browser';
import { FailureAlert, useFailureToast } from './client';
import { afterSignIn } from './sign-in-form';
import { AuthDivider, GoogleButton } from './google-button';

type Locale = InterfaceLocale;

export function RegisterForm({
  locale,
  next,
  code,
  askForCode,
  google,
  mail,
}: {
  locale: Locale;
  /** Where to continue once the account exists, already checked with safeNext. */
  next: string;
  code?: string;
  askForCode: boolean;
  google: boolean;
  mail: boolean;
}) {
  const t = useTranslations('accounts.register');
  const signIn = useTranslations('accounts.signIn');
  const router = useRouter();
  const showFailure = useFailureToast();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email')).trim().toLowerCase();
    const password = String(data.get('password'));
    const typed = String(data.get('code') ?? '').trim();
    setPending(true);
    setFailure(null);
    const result = await call(
      api(origin()).api.accounts.register.$post({
        json: { name: String(data.get('name')), email, password, locale, code: code ?? (typed || undefined) },
      }),
    );
    if (!result.ok) {
      setPending(false);
      return setFailure(result);
    }
    if (result.data.next === 'confirm_email') {
      setPending(false);
      return setSentTo(email);
    }
    const signedIn = await call(api(origin()).api.accounts['sign-in'].$post({ json: { email, password, locale } }));
    if (signedIn.ok) return afterSignIn(locale, next, router);
    // The account exists; signing in can still be refused for a moment (rate limits).
    router.push(`/${locale}/sign-in?joined=1` + (next === '/' + locale ? '' : '&next=' + encodeURIComponent(next)));
  }
  async function resend() {
    if (!sentTo) return;
    const result = await call(api(origin()).api.accounts['resend-confirmation'].$post({ json: { email: sentTo, locale } }));
    if (result.ok) toast.success(t('resent'));
    else showFailure(result);
  }
  if (sentTo)
    return (
      <Alert
        tone="success"
        title={t('confirmTitle')}
        action={
          mail ? (
            <Button variant="secondary" size="sm" onClick={resend}>
              {t('resend')}
            </Button>
          ) : undefined
        }
      >
        {t.rich('confirmText', { email: () => <Ltr>{sentTo}</Ltr> })}
      </Alert>
    );
  return (
    <div className="flex flex-col gap-5">
      {code ? (
        <Badge tone="success" dot className="w-fit">
          {t('invited')}
        </Badge>
      ) : null}
      <Form method="post" onSubmit={submit} className="gap-4">
        {askForCode ? (
          <Field>
            <FieldLabel>{t('code')}</FieldLabel>
            <Input name="code" required dir="ltr" autoComplete="off" className="num text-start rtl:text-end" />
            <FieldDescription>{t('codeHint')}</FieldDescription>
            <FieldError match="valueMissing">{t('codeMissing')}</FieldError>
          </Field>
        ) : null}
        <Field>
          <FieldLabel>{t('name')}</FieldLabel>
          <Input name="name" required maxLength={120} autoComplete="name" />
          <FieldError match="valueMissing">{t('nameMissing')}</FieldError>
        </Field>
        <Field>
          <FieldLabel>{t('email')}</FieldLabel>
          <Input name="email" type="email" required dir="ltr" autoComplete="email" className="text-start rtl:text-end" />
          <FieldError match="valueMissing">{t('emailMissing')}</FieldError>
          <FieldError match="typeMismatch">{t('emailInvalid')}</FieldError>
        </Field>
        <Field>
          <FieldLabel>{t('password')}</FieldLabel>
          <Input name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
          <FieldDescription>{t('passwordHint')}</FieldDescription>
          <FieldError match="valueMissing">{t('passwordMissing')}</FieldError>
          <FieldError match="tooShort">{t('passwordShort')}</FieldError>
        </Field>
        <FailureAlert failure={failure} />
        <Button variant="primary" block type="submit" disabled={pending}>
          {t('submit')}
        </Button>
      </Form>
      {google ? (
        <>
          <AuthDivider label={signIn('or')} />
          <GoogleButton locale={locale} label={t('google')} />
        </>
      ) : null}
    </div>
  );
}
