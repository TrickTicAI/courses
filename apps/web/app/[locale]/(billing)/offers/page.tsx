import { localeOf } from '@/platform/i18n';
import { PublicFrame } from '@/platform/frame/public';
import { OffersScreen, offersMetadata } from '@/modules/billing/web/offers-page';
type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props) {
  return offersMetadata(localeOf((await params).locale), false);
}
export default async function Page({ params }: Props) {
  const locale = localeOf((await params).locale);
  return (
    <PublicFrame locale={locale} path="/offers">
      <OffersScreen locale={locale} admin={false} />
    </PublicFrame>
  );
}
