import { localeOf } from '@/platform/i18n';
import { AccountFrame } from '@/platform/frame/learner';
import { getTranslations } from 'next-intl/server';
import { MyAffiliate } from '@/modules/billing/web/member-pages';
type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props) {
  const t = await getTranslations({
    locale: localeOf((await params).locale),
    namespace: 'billing.selling',
  });
  return { title: t('myAffiliate') };
}
export default async function Page({ params }: Props) {
  const locale = localeOf((await params).locale);
  const t = await getTranslations({ locale, namespace: 'billing.selling' });
  return (
    <AccountFrame locale={locale} path="/affiliates" title={t('myAffiliate')} description={t('affiliateLead')}>
      <MyAffiliate locale={locale} />
    </AccountFrame>
  );
}
