import { localeOf } from '@/platform/i18n';
import { getTranslations } from 'next-intl/server';
import { art } from '@platform/ui';
import { AuthPage } from '@/modules/accounts/web/auth-layout';
import { Unsubscribe } from '@/modules/billing/web/member-actions';
type Props = { params: Promise<{ locale: string; token: string }> };
export async function generateMetadata({ params }: Props) {
  const t = await getTranslations({
    locale: localeOf((await params).locale),
    namespace: 'billing.selling',
  });
  return { title: t('unsub') };
}
// The school's own sign-in layout, so a learner who opens a reminder's stop link sees whose
// school it is and can go back to it.
export default async function Page({ params }: Props) {
  const data = await params,
    locale = localeOf(data.locale),
    t = await getTranslations({ locale, namespace: 'billing.selling' });
  return (
    <AuthPage
      locale={locale}
      path={'/recovery/' + encodeURIComponent(data.token)}
      picture={art.email}
      title={t('unsub')}
      description={t('unsubText')}
      homeLink
    >
      <Unsubscribe token={data.token} />
    </AuthPage>
  );
}
