'use client';

import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { LogOut, MonitorSmartphone } from 'lucide-react';
import {
  AccountCard,
  Badge,
  Button,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Form,
  Input,
  RadioCard,
  RadioGroup,
  EmailText,
  cn,
  art,
  toast,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin, type ApiFailure } from '../../../platform/http/browser';
import { FailureAlert, rememberTheme, useFailureToast } from './client';

type Locale = InterfaceLocale;
type Theme = 'system' | 'light' | 'dark';
interface Profile {
  name: string;
  email: string;
  emailVerified: boolean;
  role: 'owner' | 'admin' | 'instructor' | 'learner';
  locale: Locale;
  theme: Theme;
}

/**
 * The profile's cards: about you (name, e-mail, language and theme), the password, sign-in
 * security (passed in by the page) and the devices signed in. Labels sit above their fields,
 * the way a person's own settings read on course platforms.
 */
export function ProfileForms({
  locale,
  profile,
  languages,
  security,
  securityFirst,
}: {
  locale: Locale;
  profile: Profile;
  languages: Locale[];
  security?: ReactNode;
  /** An administrator who still has to verify their second step sees that card first. */
  securityFirst?: boolean;
}) {
  const t = useTranslations('accounts.profile');
  const tl = useTranslations('accounts.languages');
  const router = useRouter();
  const showFailure = useFailureToast();
  const [language, setLanguage] = useState<Locale>(profile.locale);
  const [theme, setTheme] = useState<Theme>(profile.theme);
  const [saving, setSaving] = useState(false);
  const [detailsFailure, setDetailsFailure] = useState<ApiFailure | null>(null);
  const [passwordFailure, setPasswordFailure] = useState<ApiFailure | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [changing, setChanging] = useState(false);
  const choices = Array.from(new Set([...languages, profile.locale]));

  async function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name'));
    setSaving(true);
    setDetailsFailure(null);
    const result = await call(api(origin()).api.accounts.profile.$patch({ json: { name, locale: language, theme } }));
    setSaving(false);
    if (!result.ok) return setDetailsFailure(result);
    rememberTheme(theme);
    toast.success(t('saved'));
    if (language !== locale) router.push(`/${language}/profile`);
    router.refresh();
  }
  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const newPassword = String(data.get('newPassword'));
    if (newPassword !== String(data.get('confirm'))) return setMismatch(true);
    setMismatch(false);
    setChanging(true);
    setPasswordFailure(null);
    const result = await call(
      api(origin()).api.accounts.profile.password.$post({
        json: { currentPassword: String(data.get('currentPassword')), newPassword, locale },
      }),
    );
    setChanging(false);
    if (!result.ok) return setPasswordFailure(result);
    form.reset();
    toast.success(t('passwordChanged'));
  }
  async function signOutOthers() {
    const result = await call(api(origin()).api.accounts.profile['revoke-other-sessions'].$post({ json: {} }));
    if (result.ok) toast.success(t('othersSignedOut'));
    else showFailure(result);
  }
  async function signOut() {
    const result = await call(api(origin()).api.accounts['sign-out'].$post({ json: {} }));
    if (!result.ok) return showFailure(result);
    router.push('/' + locale);
    router.refresh();
  }

  const field = 'flex flex-col gap-2';
  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      {securityFirst ? security : null}
      <Form method="post" onSubmit={saveDetails}>
        <AccountCard
          art={art.people}
          title={t('details')}
          description={t('detailsText')}
          footer={
            <Button variant="primary" type="submit" disabled={saving}>
              {t('save')}
            </Button>
          }
        >
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <Field className={field}>
              <FieldLabel>{t('name')}</FieldLabel>
              <Input name="name" required maxLength={120} defaultValue={profile.name} autoComplete="name" />
              <FieldError match="valueMissing">{t('nameMissing')}</FieldError>
            </Field>
            <div className={field}>
              <span className="text-sm font-medium text-fg">{t('email')}</span>
              {/* The address keeps its line; on a narrow phone the badge moves under it instead of squeezing it. */}
              <div className="flex min-h-10 min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 rounded-md bg-surface-2 px-3 py-2 text-base text-fg">
                <span dir="ltr" className="min-w-0 grow wrap-anywhere rtl:text-right">
                  <EmailText value={profile.email} />
                </span>
                {profile.emailVerified ? <Badge tone="success">{t('verified')}</Badge> : <Badge tone="warning">{t('unverified')}</Badge>}
              </div>
            </div>
          </div>
          <div className={field}>
            <span id="profile-language" className="text-sm font-medium text-fg">{t('language')}</span>
            <RadioGroup
              value={language}
              onValueChange={(value) => setLanguage(value as Locale)}
              aria-labelledby="profile-language"
              aria-describedby="profile-language-text"
              // As many columns as languages (up to three), so two never leave an empty third.
              className={cn('grid gap-3', choices.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3')}
            >
              {choices.map((value) => <RadioCard key={value} value={value} title={tl(value)} />)}
            </RadioGroup>
            <p id="profile-language-text" className="text-sm text-fg-3">{t('languageText')}</p>
          </div>
          <div className={field}>
            <span id="profile-theme" className="text-sm font-medium text-fg">{t('theme')}</span>
            <RadioGroup value={theme} onValueChange={(value) => setTheme(value as Theme)} aria-labelledby="profile-theme" className="grid gap-3 sm:grid-cols-3">
              <RadioCard value="system" title={t('themes.system')} description={t('themes.systemText')} />
              <RadioCard value="light" title={t('themes.light')} />
              <RadioCard value="dark" title={t('themes.dark')} />
            </RadioGroup>
          </div>
          <FailureAlert failure={detailsFailure} />
        </AccountCard>
      </Form>

      <Form method="post" onSubmit={changePassword}>
        <AccountCard
          art={art.lock}
          title={t('password')}
          description={t('passwordText')}
          footer={
            <Button variant="secondary" type="submit" disabled={changing}>
              {t('changePassword')}
            </Button>
          }
        >
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <Field className={field}>
              <FieldLabel>{t('currentPassword')}</FieldLabel>
              <Input name="currentPassword" type="password" required autoComplete="current-password" />
              <FieldError match="valueMissing">{t('passwordMissing')}</FieldError>
            </Field>
            <div aria-hidden className="max-md:hidden" />
            <Field className={field}>
              <FieldLabel>{t('newPassword')}</FieldLabel>
              <Input name="newPassword" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
              <FieldDescription>{t('passwordHint')}</FieldDescription>
              <FieldError match="valueMissing">{t('passwordMissing')}</FieldError>
              <FieldError match="tooShort">{t('passwordShort')}</FieldError>
            </Field>
            <Field className={field} invalid={mismatch}>
              <FieldLabel>{t('confirm')}</FieldLabel>
              <Input name="confirm" type="password" required autoComplete="new-password" />
              <FieldError match={mismatch}>{t('mismatch')}</FieldError>
            </Field>
          </div>
          <FailureAlert failure={passwordFailure} />
        </AccountCard>
      </Form>

      {securityFirst ? null : security}

      <AccountCard
        title={t('sessions')}
        description={t('sessionsText')}
        footer={
          <>
            <Button variant="ghost" onClick={signOut}>
              <LogOut aria-hidden className="icon-dir" />
              {t('signOut')}
            </Button>
            <Button variant="secondary" onClick={signOutOthers}>
              <MonitorSmartphone aria-hidden />
              {t('signOutOthers')}
            </Button>
          </>
        }
      />
    </div>
  );
}
