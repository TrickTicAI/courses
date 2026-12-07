import { getTranslations } from 'next-intl/server';
import { art } from '@platform/ui';
import { localeOf } from '@/platform/i18n';
import { one, type PageProps } from '@/platform/frame/metadata';
import { AuthPage } from '@/modules/accounts/web/auth-layout';
import { UnsubscribeButton } from '@/modules/broadcasts/web/unsubscribe-button';
export { generateMetadata } from '@/modules/broadcasts/web/unsubscribe';

// The school's own sign-in layout, so a reader who opens a broadcast's stop link sees whose
// school it is and can go back to it.
export default async function Page({ params, searchParams }: PageProps) {
  const locale = localeOf((await params).locale);
  const t = await getTranslations({ locale, namespace: 'broadcasts' });
  const token = one((await searchParams).token) ?? '';
  return (
    <AuthPage
      locale={locale}
      path={token ? '/unsubscribe?token=' + encodeURIComponent(token) : '/unsubscribe'}
      picture={art.email}
      title={t('unsubscribe')}
      description={t('transactional')}
      homeLink
    >
      <UnsubscribeButton token={token} />
    </AuthPage>
  );
}
