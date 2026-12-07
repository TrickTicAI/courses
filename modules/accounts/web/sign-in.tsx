import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Alert, UiLink } from '@platform/ui';
import { localeOf } from '../../../platform/i18n';
import { providerId } from '../../../platform/auth/oidc';
import { getSetting } from '../../../platform/settings';
import { one, pageMetadata, safeNext, viewer, type PageProps } from '../../../platform/frame';
import { AuthPage } from './auth-layout';
import { SignInForm } from './sign-in-form';
import { withNext } from './with-next';
import { SupportLine, supportContact } from './support';

export const generateMetadata = pageMetadata('accounts.signIn');

export default async function SignInPage({ params, searchParams }: PageProps) {
  const locale = localeOf((await params).locale);
  const query = await searchParams;
  const next = safeNext(locale, one(query.next));
  const joined = one(query.joined) === '1';
  if (await viewer()) redirect(next);
  const [t, tf, google, smtp, open, oidc, contact] = await Promise.all([
    getTranslations({ locale, namespace: 'accounts.signIn' }),
    getTranslations({ locale, namespace: 'accounts.forgot' }),
    getSetting('auth.google'),
    getSetting('email.smtp'),
    getSetting('auth.signup'), getSetting('accounts.oidc'),
    supportContact(),
  ]);
  return (
    <AuthPage
      locale={locale}
      path="/sign-in"
      offers
      title={t('title')}
      description={t('lead')}
      footer={
        <>
          {open ? (
            <>
              {t('newHere')}{' '}
              <UiLink href={withNext(`/${locale}/register`, locale, next)} className="font-medium text-brand-text underline underline-offset-4">
                {t('createAccount')}
              </UiLink>
            </>
          ) : (
            t('inviteOnly')
          )}
          {contact.primary ? (
            <span className="mt-2 block">
              <SupportLine lead={t('trouble')} contact={contact} label={tf('contactSchool')} helpLabel={tf('helpPage')} />
            </span>
          ) : null}
        </>
      }
    >
      {joined ? <Alert tone="success" title={t('joined')} /> : null}
      <SignInForm provider={oidc?{id:providerId(oidc.issuer),name:oidc.name}:null} locale={locale} next={next} google={Boolean(google)} mail={Boolean(smtp)} />
    </AuthPage>
  );
}
