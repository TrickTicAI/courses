import { getTranslations } from 'next-intl/server';
import { LinkButton, art } from '@platform/ui';
import { localeOf } from '../../../platform/i18n';
import { getSetting } from '../../../platform/settings';
import { pageMetadata, type PageProps } from '../../../platform/frame/metadata';
import { AuthPage, OutlineLinkButton } from './auth-layout';
import { ForgotForm } from './recovery-forms';
import { HelpPageLink, SupportLine, supportContact } from './support';

export const generateMetadata = pageMetadata('accounts.forgot');

export default async function ForgotPage({ params }: PageProps) {
  const locale = localeOf((await params).locale);
  const [t, smtp, contact] = await Promise.all([
    getTranslations({ locale, namespace: 'accounts' }),
    getSetting('email.smtp'),
    supportContact(),
  ]);
  const back = <OutlineLinkButton href={`/${locale}/sign-in`}>{t('forgot.back')}</OutlineLinkButton>;
  const help = { contact, label: t('forgot.contactSchool'), helpLabel: t('forgot.helpPage') };
  if (smtp)
    return (
      <AuthPage
        locale={locale}
        path="/forgot-password"
        variant="form"
        title={t('forgot.title')}
        description={t('forgot.lead')}
        picture={art.email}
        footer={contact.primary ? <SupportLine lead={t('forgot.needHelp')} {...help} /> : undefined}
      >
        <ForgotForm locale={locale} />
        {back}
      </AuthPage>
    );
  // Without e-mail the school resets passwords by hand: ask it directly when it says how.
  return (
    <AuthPage
      locale={locale}
      path="/forgot-password"
      variant="notice"
      title={contact.primary ? t('forgot.askSchool') : t('forgot.noMail')}
      description={contact.primary ? t('forgot.askSchoolText') : t('forgot.noMailText')}
      picture={art.email}
      footer={contact.help ? <HelpPageLink href={contact.help} label={t('forgot.helpPage')} /> : undefined}
    >
      {contact.primary ? (
        <LinkButton variant="primary" block href={contact.primary}>
          {t('forgot.contactSchool')}
        </LinkButton>
      ) : null}
      {back}
    </AuthPage>
  );
}
