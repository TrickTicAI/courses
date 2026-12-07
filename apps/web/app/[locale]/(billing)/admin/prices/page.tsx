import { localeOf } from '@/platform/i18n';
import { AdminFrame } from '@/platform/frame/admin';
import Screen, { screenMetadata } from '@/modules/billing/web/prices-page';

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
  return screenMetadata(localeOf((await params).locale));
}

export default async function Page({ params }: Props) {
  const locale = localeOf((await params).locale);
  return (
    <AdminFrame locale={locale} path="/admin/prices">
      <Screen locale={locale} />
    </AdminFrame>
  );
}
