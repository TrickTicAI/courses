import { localeOf } from '@/platform/i18n';
import { AdminFrame } from '@/platform/frame/admin';
import { offersMetadata } from '@/modules/billing/web/offers-page';
import { AdminOffersScreen } from '@/modules/billing/web/offers-admin';
type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props) {
  return offersMetadata(localeOf((await params).locale), true);
}
export default async function Page({ params }: Props) {
  const locale = localeOf((await params).locale);
  return (
    <AdminFrame locale={locale} path="/admin/offers">
      <AdminOffersScreen locale={locale} />
    </AdminFrame>
  );
}
