import { localeOf } from '@/platform/i18n';
import { AdminFrame } from '@/platform/frame/admin';
import Screen, { screenMetadata } from '@/modules/analytics/web/analytics-page';

type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props) {
  return screenMetadata(localeOf((await params).locale));
}

export default async function Page({ params, searchParams }: Props) {
  const locale = localeOf((await params).locale);
  return (
    <AdminFrame locale={locale} path="/admin/analytics">
      <Screen locale={locale} searchParams={searchParams} />
    </AdminFrame>
  );
}
