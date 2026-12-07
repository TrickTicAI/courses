import { headers } from 'next/headers';
import { getTranslations } from 'next-intl/server';
import { localeOf } from '../../../platform/i18n';
import { getSetting } from '../../../platform/settings';
import { AccountFrame } from '../../../platform/frame/learner';
import { pageMetadata, requireViewer, type PageProps } from '../../../platform/frame';
import { readProfile } from '../server/account';
import { appSession } from '../../../platform/auth/admin-session';
import { SecurityProfile } from './security-profile';
import { ProfileForms } from './profile-forms';

export const generateMetadata = pageMetadata('accounts.profile');

export default async function ProfilePage({ params }: PageProps) {
  const locale = localeOf((await params).locale);
  const person=await requireViewer(locale, '/profile');
  const signed=await appSession(await headers());
  const [t, profile, languages] = await Promise.all([
    getTranslations({ locale, namespace: 'accounts.profile' }),
    readProfile(await headers()),
    getSetting('settings.languages'),
  ]);
  return (
    <AccountFrame locale={locale} path="/profile" title={t('title')} description={t('lead')}>
      <ProfileForms
        locale={locale}
        profile={profile}
        languages={languages}
        security={<SecurityProfile enabled={signed?.user.twoFactorEnabled ?? false} required={!!person.needsSecondStep} />}
        securityFirst={!!person.needsSecondStep}
      />
    </AccountFrame>
  );
}
