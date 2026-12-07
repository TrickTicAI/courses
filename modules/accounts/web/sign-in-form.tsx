'use client';

import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Alert, Button, Field, FieldError, FieldLabel, Form, Input, UiLink, toast } from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin, type ApiFailure } from '../../../platform/http/browser';
import { FailureAlert, rememberTheme, useFailureToast } from './client';
import { Verify } from './verify';
import { SignInOptions } from './sign-in-options';
import { AuthDivider, GoogleButton } from './google-button';

type Locale = InterfaceLocale;

/** After any sign-in: apply the person's theme and language, then go where they were heading. */
export async function afterSignIn(locale: Locale, next: string, router: ReturnType<typeof useRouter>) {
  const profile = await call(api(origin()).api.accounts.profile.$get());
  let target = next;
  if (profile.ok) {
    rememberTheme(profile.data.theme);
    if (profile.data.locale !== locale && (next === '/' + locale || next.startsWith('/' + locale + '/')))
      target = '/' + profile.data.locale + next.slice(locale.length + 1);
  }
  router.push(target);
  router.refresh();
}

export function SignInForm({ locale, next, google, mail, provider }: { locale: Locale; next: string; google: boolean; mail: boolean; provider:{id:string;name:string}|null }) {
  const t = useTranslations('accounts.signIn');
  const router = useRouter();
  const showFailure = useFailureToast();
  const [challenge,setChallenge]=useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [unverified, setUnverified] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email')).trim();
    setPending(true);
    setFailure(null);
    setUnverified(null);
    const result = await call(
      api(origin()).api.accounts['sign-in'].$post({
        json: { email, password: String(data.get('password')), locale },
      }),
    );
    if (result.ok && result.data.twoStep) { setChallenge(true);setPending(false);return; }
    if (result.ok) return afterSignIn(locale, next, router);
    setPending(false);
    if (result.code === 'email_not_verified') setUnverified(email);
    else setFailure(result);
  }
  async function resend() {
    if (!unverified) return;
    const result = await call(
      api(origin()).api.accounts['resend-confirmation'].$post({ json: { email: unverified, locale } }),
    );
    if (result.ok) toast.success(t('resent'));
    else showFailure(result);
  }
  if (challenge) return <Verify onVerified={()=>afterSignIn(locale,next,router)} />;
  return (
    <div className="flex flex-col gap-5">
      <Form method="post" onSubmit={submit} className="gap-4">
        <Field>
          <FieldLabel>{t('email')}</FieldLabel>
          <Input name="email" type="email" required dir="ltr" autoComplete="email" className="text-start rtl:text-end" />
          <FieldError match="valueMissing">{t('emailMissing')}</FieldError>
          <FieldError match="typeMismatch">{t('emailInvalid')}</FieldError>
        </Field>
        <Field>
          <div className="flex items-baseline justify-between gap-3">
            <FieldLabel>{t('password')}</FieldLabel>
            <UiLink href={`/${locale}/forgot-password`} className="text-xs font-medium text-brand-text underline-offset-4 hover:underline">
              {t('forgot')}
            </UiLink>
          </div>
          <Input name="password" type="password" required autoComplete="current-password" />
          <FieldError match="valueMissing">{t('passwordMissing')}</FieldError>
        </Field>
        {unverified ? (
          <Alert
            tone="warning"
            title={t('unverified')}
            action={
              mail ? (
                <Button variant="secondary" size="sm" type="button" onClick={resend}>
                  {t('resend')}
                </Button>
              ) : undefined
            }
          >
            {mail ? t('unverifiedText') : t('unverifiedNoMail')}
          </Alert>
        ) : null}
        <FailureAlert failure={failure} />
        <Button variant="primary" block type="submit" disabled={pending}>
          {t('submit')}
        </Button>
      </Form>
      <AuthDivider label={t('or')} />
      <div className="flex flex-col gap-2.5">
        {google ? <GoogleButton locale={locale} label={t('google')} /> : null}
        <SignInOptions provider={provider} next={next} onSuccess={() => afterSignIn(locale, next, router)} />
      </div>
    </div>
  );
}
