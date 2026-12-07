import { notFound } from 'next/navigation';
import { localeOf } from '@/platform/i18n';
import { OrderDocuments } from '@/modules/billing/web/order-documents';
import { OverrideAccess, ReportDispute } from '@/modules/billing/web/member-actions';
import { AdminFrame } from '@/platform/frame/admin';
import { viewer } from '@/platform/frame';
import Screen, { screenMetadata } from '@/modules/orders/web/order-page';

type Props = { params: Promise<{ locale: string; orderId: string }> };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata({ params }: Props) {
  const { locale, orderId } = await params;
  return screenMetadata(localeOf(locale), orderId);
}

export default async function Page({ params }: Props) {
  const { locale: raw, orderId } = await params;
  const locale = localeOf(raw);
  if (!uuid.test(orderId)) notFound();
  const { title } = await screenMetadata(locale, orderId);
  const owner = (await viewer())?.role === 'owner';
  return (
    <AdminFrame locale={locale} path={'/admin/orders/' + orderId} pageName={title}>
      <Screen
        locale={locale}
        orderId={orderId}
        tools={(order) => {
          const tools = [
            ['paid', 'refunded', 'disputed'].includes(order.status) && <OrderDocuments key="documents" orderId={orderId} />,
            owner && order.provider === 'grow' && order.status === 'paid' && <ReportDispute key="dispute" orderId={orderId} />,
            order.kind === 'instalment' && <OverrideAccess key="access" orderId={orderId} enabled={!!order.keepAccess} />,
          ].filter(Boolean);
          return tools.length ? <>{tools}</> : null;
        }}
      />
    </AdminFrame>
  );
}
