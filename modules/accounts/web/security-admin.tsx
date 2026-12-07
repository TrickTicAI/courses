import { headers } from 'next/headers';
import { getTranslations } from 'next-intl/server';
import { PageBar, PageBody } from '@platform/ui';
import { AdminFrame } from '../../../platform/frame/admin';
import { pageMetadata, viewer, type PageProps } from '../../../platform/frame';
import { localeOf } from '../../../platform/i18n';
import { getSetting } from '../../../platform/settings';
import { securityPolicy } from '../server/security';
import { teamSecondStep } from '../server/people';
import { PolicyForm } from './security-policy';
export const generateMetadata = pageMetadata('accounts.security');
export default async function SecurityAdmin({ params }: PageProps) {
  const locale = localeOf((await params).locale),
    path = '/admin/sign-in',
    person = await viewer();
  if (person?.role !== 'owner')
    return (
      <AdminFrame ownerOnly locale={locale} path={path}>
        {null}
      </AdminFrame>
    );
  const h = await headers();
  const [t, data, team, school, color] = await Promise.all([
    getTranslations({ locale, namespace: 'accounts.security' }),
    securityPolicy(h),
    teamSecondStep(h),
    getSetting('site.name'),
    getSetting('site.brandColor'),
  ]);
  return (
    <AdminFrame ownerOnly locale={locale} path={path}>
      <PageBar title={t('title')} info={t('description')} />
      <PageBody>
        <PolicyForm initial={data} team={team} school={school} color={color} me={person.id} />
      </PageBody>
    </AdminFrame>
  );
}
