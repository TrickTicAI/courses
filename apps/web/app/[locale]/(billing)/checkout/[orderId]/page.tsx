import { notFound } from 'next/navigation';
import { localeOf } from '@/platform/i18n';
import Screen, { screenMetadata } from '@/modules/billing/web/checkout-page';

type Props = {
  params: Promise<{ locale: string; orderId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: Props) {
  return screenMetadata(localeOf((await params).locale));
}

export default async function Page({ params, searchParams }: Props) {
  const { locale: raw, orderId } = await params;
  const locale = localeOf(raw);
  if (!uuid.test(orderId)) notFound();
  return <Screen locale={locale} orderId={orderId} searchParams={searchParams} />;
}
