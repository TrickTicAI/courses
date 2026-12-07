import { getTranslations } from 'next-intl/server';
import { LinkButton, art } from '@platform/ui';
import { getSetting } from '../../../platform/settings';
import { localeOf } from '../../../platform/i18n';
import { one, pageMetadata, type PageProps } from '../../../platform/frame/metadata';
import { AuthPage, OutlineLinkButton } from './auth-layout';
import { ResetForm } from './recovery-forms';
import { HelpPageLink, SupportLine, supportContact } from './support';

export const generateMetadata = pageMetadata('accounts.reset');

// Without a support contact in the settings, the From address on the school's emails is its only
// learner-visible mailbox.
function schoolContact(from: string) {
  const [mailbox, domain] = from.split('@');
  if (/^(?:do[._-]?)?not?[._-]?reply(?:[+._-]|$)/i.test(mailbox)) return null;
  return `mailto:${encodeURIComponent(mailbox)}@${domain}`;
}

export default async function ResetPage({ params, searchParams }: PageProps) {
  const locale = localeOf((await params).locale);
  const token = one((await searchParams).token)?.slice(0, 256);
  const [t, smtp, support] = await Promise.all([
    getTranslations({ locale, namespace: 'accounts' }),
    token ? null : getSetting('email.smtp'),
    supportContact(),
  ]);
  const forgotUrl = `/${locale}/forgot-password`;
  const back = <OutlineLinkButton href={`/${locale}/sign-in`}>{t('reset.back')}</OutlineLinkButton>;
  if (token) {
    return (
      <AuthPage
        locale={locale}
        path="/reset-password"
        title={t('reset.title')}
        description={t('reset.lead')}
        picture={art.shield}
        footer={
          support.primary ? (
            <SupportLine lead={t('forgot.needHelp')} contact={support} label={t('forgot.contactSchool')} helpLabel={t('forgot.helpPage')} />
          ) : undefined
        }
      >
        <ResetForm locale={locale} token={token} />
        {back}
      </AuthPage>
    );
  }
  const contact = support.primary ?? (smtp && schoolContact(smtp.from));
  // One paragraph says what to do, matched to what this school can do: send a new link itself,
  // be written to, or neither.
  const instruction = contact ? t('reset.missingContact') : smtp ? t('reset.missingText') : t('reset.missingNoMail');
  return (
    <AuthPage
      locale={locale}
      path="/reset-password"
      variant="notice"
      title={t('reset.missing')}
      description={instruction}
      picture={art.unplugged}
      footer={support.help ? <HelpPageLink href={support.help} label={t('forgot.helpPage')} /> : undefined}
    >
      {contact || smtp ? (
        <LinkButton variant="primary" block href={contact || forgotUrl}>
          {contact ? t('forgot.contactSchool') : t('reset.newLink')}
        </LinkButton>
      ) : null}
      {contact && smtp ? <OutlineLinkButton href={forgotUrl}>{t('reset.newLink')}</OutlineLinkButton> : null}
      {back}
    </AuthPage>
  );
}
