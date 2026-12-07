import { localeOf } from '@/platform/i18n';
import { AdminFrame } from '@/platform/frame/admin';
import { getTranslations } from 'next-intl/server';
import { AdminAffiliatesScreen } from '@/modules/billing/web/affiliates-admin';
type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props) {
  const t = await getTranslations({
    locale: localeOf((await params).locale),
    namespace: 'billing.selling',
  });
  return { title: t('affiliate') };
}
export default async function Page({ params }: Props) {
  const locale = localeOf((await params).locale);
  return (
    <AdminFrame locale={locale} path="/admin/affiliates">
      <AdminAffiliatesScreen locale={locale} />
    </AdminFrame>
  );
}
