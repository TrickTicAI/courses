'use client';

import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Alert, Button, Field, FieldError, FieldGrid, FieldLabel, Form, InfoTip, Input, Ltr, art, toast } from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin, type ApiFailure } from '../../../platform/http/browser';

type Locale = InterfaceLocale;

/** A field's label with its ⓘ beside it, so the explanation is one click away instead of a helper line. */
function Label({ children, info }: { children: string; info?: React.ReactNode }) {
  return (
    <span className="flex min-h-6 items-center gap-1">
      <FieldLabel>{children}</FieldLabel>
      {info ? <InfoTip about={children}>{info}</InfoTip> : null}
    </span>
  );
}

function Failure({ failure }: { failure: ApiFailure | null }) {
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

async function signIn(email: string, password: string, locale: Locale) {
  return call(api(origin()).api.accounts['sign-in'].$post({ json: { email, password, locale } }));
}

/** Claim the installation with the installer's one-time code and create the owner. */
export function ClaimForm({ id, locale, next, emailLocked }: { id: string; locale: Locale; next: string; emailLocked: boolean }) {
  const t = useTranslations('setup.claim');
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get('email')).trim().toLowerCase();
    const password = String(data.get('password'));
    setPending(true);
    setFailure(null);
    const claimed = await call(
      api(origin()).api.setup.claim.$post(
        { json: { code: String(data.get('code')).trim(), name: String(data.get('name')).trim(), email, password } },
        { headers: { 'accept-language': locale } },
      ),
    );
    if (!claimed.ok) {
      setPending(false);
      return setFailure(claimed);
    }
    // The code and password leave the page's state as soon as they are used.
    form.reset();
    const session = await signIn(email, password, locale);
    if (!session.ok) {
      setPending(false);
      return setFailure(session);
    }
    router.push(next);
    router.refresh();
  }
  return (
    <Form method="post" id={id} onSubmit={submit} className="gap-5">
      <FieldGrid>
        <Field>
          <Label info={t('codeText')}>{t('code')}</Label>
          <Input name="code" type="password" required autoComplete="one-time-code" dir="ltr" className="num text-start" />
          <FieldError match="valueMissing">{t('codeMissing')}</FieldError>
        </Field>
        <Field>
          <Label>{t('name')}</Label>
          <Input name="name" required maxLength={120} autoComplete="name" />
          <FieldError match="valueMissing">{t('nameMissing')}</FieldError>
        </Field>
        <Field>
          <Label info={emailLocked ? t('emailLocked') : undefined}>{t('email')}</Label>
          <Input name="email" type="email" required dir="ltr" className="text-start rtl:text-end" autoComplete="email" />
          <FieldError match="valueMissing">{t('emailMissing')}</FieldError>
          <FieldError match="typeMismatch">{t('emailInvalid')}</FieldError>
        </Field>
        <Field>
          <Label info={t('passwordHint')}>{t('password')}</Label>
          <Input name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
          <FieldError match="valueMissing">{t('passwordMissing')}</FieldError>
          <FieldError match="tooShort">{t('passwordShort')}</FieldError>
        </Field>
      </FieldGrid>
      <Failure failure={failure} />
      {pending ? <span className="sr-only" role="status">{t('working')}</span> : null}
    </Form>
  );
}

/** A claimed but unfinished installation: the owner signs in to carry on. */
export function ResumeForm({ id, locale, next }: { id: string; locale: Locale; next: string }) {
  const t = useTranslations('setup.resume');
  const router = useRouter();
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setFailure(null);
    const result = await signIn(String(data.get('email')).trim(), String(data.get('password')), locale);
    if (!result.ok) return setFailure(result);
    router.push(next);
    router.refresh();
  }
  return (
    <Form method="post" id={id} onSubmit={submit} className="gap-5">
      <FieldGrid>
        <Field>
          <Label>{t('email')}</Label>
          <Input name="email" type="email" required dir="ltr" className="text-start rtl:text-end" autoComplete="email" />
          <FieldError match="valueMissing">{t('emailMissing')}</FieldError>
        </Field>
        <Field>
          <Label>{t('password')}</Label>
          <Input name="password" type="password" required autoComplete="current-password" />
          <FieldError match="valueMissing">{t('passwordMissing')}</FieldError>
        </Field>
      </FieldGrid>
      <Failure failure={failure} />
    </Form>
  );
}

/** Lock the wizard for good and open the school's admin. */
export function FinishButton({ locale, label }: { locale: Locale; label: string }) {
  const t = useTranslations('setup.finish');
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  async function finish() {
    setPending(true);
    const result = await call(api(origin()).api.setup.complete.$post({ json: {} }));
    if (!result.ok && result.code !== 'setup_locked') {
      setPending(false);
      return setFailure(result);
    }
    toast.success(t('done'));
    // A new school starts with its first course.
    router.push(`/${locale}/admin/courses`);
    router.refresh();
  }
  return (
    <div className="flex flex-col items-end gap-2 max-sm:order-first max-sm:w-full">
      {failure ? <Failure failure={failure} /> : null}
      <Button variant="primary" size="lg" art={art.launch} className="h-auto min-h-11 max-w-full whitespace-normal py-2 max-sm:w-full" onClick={finish} disabled={pending}>
        {label}
      </Button>
    </div>
  );
}
