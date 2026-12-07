import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Alert, UiLink, art } from '@platform/ui';
import { localeOf } from '../../../platform/i18n';
import { getSetting } from '../../../platform/settings';
import { one, pageMetadata, safeNext, viewer, type PageProps } from '../../../platform/frame';
import { AuthPage } from './auth-layout';
import { RegisterForm } from './register-form';
import { withNext } from './with-next';

export const generateMetadata = pageMetadata('accounts.register');

export default async function RegisterPage({ params, searchParams }: PageProps) {
  const locale = localeOf((await params).locale);
  const query = await searchParams;
  const code = one(query.code)?.slice(0, 256);
  const next = safeNext(locale, one(query.next));
  if (await viewer()) redirect(next);
  const [t, mode, open, confirm, smtp, google] = await Promise.all([
    getTranslations({ locale, namespace: 'accounts.register' }),
    getSetting('settings.signupMode'),
    getSetting('auth.signup'),
    getSetting('auth.confirmEmail'),
    getSetting('email.smtp'),
    getSetting('auth.google'),
  ]);
  // Open sign-up is off until the installation's setup wizard finishes.
  const policy = mode === 'open' && !open ? 'closed' : mode;
  const blocked = confirm && !smtp;
  return (
    <AuthPage
      locale={locale}
      path="/register"
      offers
      title={code ? t('titleInvited') : t('title')}
      description={code ? t('leadInvited') : t('lead.' + policy)}
      picture={code ? art.email : art.sprout}
      footer={
        <>
          {t('haveAccount')}{' '}
          <UiLink href={withNext(`/${locale}/sign-in`, locale, next)} className="font-medium text-brand-text underline underline-offset-4">
            {t('signIn')}
          </UiLink>
        </>
      }
    >
      {blocked ? (
        <Alert tone="warning" title={t('mailMissing')}>
          {t('mailMissingText')}
        </Alert>
      ) : policy === 'closed' && !code ? (
        <Alert tone="info" title={t('closed')}>
          {t('closedText')}
        </Alert>
      ) : (
        <RegisterForm
          locale={locale}
          next={next}
          code={code}
          askForCode={policy !== 'open' && !code}
          google={Boolean(google) && policy === 'open'}
          mail={Boolean(smtp)}
        />
      )}
    </AuthPage>
  );
}
