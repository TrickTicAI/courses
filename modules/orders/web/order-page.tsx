import { getTranslations } from 'next-intl/server';
import { ListFilter, ReceiptText, UserRound } from 'lucide-react';
import {
  Avatar,
  Badge,
  CopyValue,
  FactList,
  LinkButton,
  Ltr,
  NotFoundPage,
  PageBar,
  PageBody,
  PageColumns,
  Panel,
  ServiceMark,
  art,
} from '@platform/ui';
import { CommerceError } from '../index';
import { detail } from '../server/service';
import { money, type Locale } from './format';
import { LocalTime } from './local-time';
import { OrderTimeline, RefundButton } from './order-client';
import { StatusBadge } from './orders-client';

export async function screenMetadata(locale: Locale, orderId: string) {
  const t = await getTranslations({ locale, namespace: 'orders' });
  return { title: t('detailTitle', { id: orderId.slice(0, 8) }) };
}

const providers = { stripe: 'Stripe', grow: 'Grow' } as Record<string, string>;

export default async function OrderScreen({
  locale,
  orderId,
  tools,
}: {
  locale: Locale;
  orderId: string;
  /** The order's extra tools from other modules (documents, disputes, access), or null when none apply. */
  tools: (order: Awaited<ReturnType<typeof detail>>) => React.ReactNode;
}) {
  const t = await getTranslations({ locale, namespace: 'orders' });
  const common = await getTranslations({ locale, namespace: 'billing.common' });
  const order = await detail(orderId).catch((error) => {
    if (error instanceof CommerceError && error.code === 'order_not_found') return null;
    throw error;
  });
  if (!order)
    return (
      <NotFoundPage
        art={art.search}
        title={(await getTranslations({ locale, namespace: 'billing.errors' }))('order_not_found')}
        action={null}
      />
    );
  const amount = (minor: number) => (minor ? money(locale, minor, order.currency) : common('free'));
  const discount = order.originalMinor - order.amountMinor;
  const extra = tools(order);
  const figures: { key: string; label: string; value: React.ReactNode; note?: React.ReactNode; tone?: string }[] = [
    { key: 'price', label: order.kind === 'course' ? t('price') : t('offerPrice'), value: amount(order.originalMinor) },
    ...(discount > 0
      ? [
          {
            key: 'discount',
            label: t('discount'),
            value: money(locale, -discount, order.currency),
            note: order.coupon ? (
              <Badge tone="outline">
                <Ltr>{order.coupon}</Ltr>
              </Badge>
            ) : undefined,
          },
        ]
      : []),
    {
      key: 'paid',
      label: t('paid'),
      value: amount(order.amountMinor),
      note: order.taxMinor ? (
        <span>{t('netTax', { net: amount(order.netMinor), tax: amount(order.taxMinor) })}</span>
      ) : undefined,
    },
    ...(order.reversedMinor
      ? [{ key: 'reversed', label: t('reversed'), value: money(locale, -order.reversedMinor, order.currency), tone: 'text-warning' }]
      : []),
  ];
  const base = '/' + locale + '/admin/orders';
  return (
    <>
      <PageBar
        title={t('detailTitle', { id: order.id.slice(0, 8) })}
        meta={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <StatusBadge status={order.status} free={order.amountMinor === 0} />
            <span>
              {order.title}
              {' · '}
              <LocalTime value={order.createdAt} locale={locale} />
            </span>
          </span>
        }
        actions={
          order.status === 'paid' && order.amountMinor > 0 ? (
            <RefundButton
              orderId={order.id}
              amount={money(locale, order.amountMinor, order.currency)}
              email={order.email}
              course={order.title}
            />
          ) : null
        }
      />
      <PageBody>
        <PageColumns
          asideLabel={t('facts')}
          aside={
            <>
              <Panel icon={<UserRound aria-hidden />} title={t('customer')}>
                <div className="flex items-center gap-3">
                  <Avatar name={order.name || order.email} decorative />
                  <div className="flex min-w-0 flex-col">
                    <span className="text-base font-medium break-words text-fg">
                      {order.name ?? <Ltr>{order.email}</Ltr>}
                    </span>
                    {order.name ? (
                      <span className="text-sm break-words text-fg-3">
                        <Ltr>{order.email}</Ltr>
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge tone={order.userId ? 'success' : 'neutral'} dot>
                    {order.userId ? t('linked') : t('notLinked')}
                  </Badge>
                  <LinkButton variant="secondary" size="sm" href={base + '?email=' + encodeURIComponent(order.email)}>
                    <ListFilter aria-hidden />
                    {t('sameCustomerShort')}
                  </LinkButton>
                </div>
              </Panel>
              <Panel icon={<ReceiptText aria-hidden />} title={t('facts')}>
                <FactList
                  className="grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-x-4"
                  items={[
                    { label: t('kind'), value: t(order.kind === 'course' ? 'single' : order.kind) },
                    {
                      label: t('provider'),
                      value: order.provider ? (
                        order.provider === 'stripe' || order.provider === 'grow' ? (
                          <ServiceMark service={order.provider} size="sm" withName />
                        ) : (
                          <span className="font-medium">{providers[order.provider] ?? order.provider}</span>
                        )
                      ) : null,
                    },
                    {
                      label: t('coupon'),
                      value: order.coupon ? <Ltr className="font-medium">{order.coupon}</Ltr> : null,
                    },
                  ]}
                />
                <div className="flex min-w-0 flex-col gap-1 border-t border-line pt-4">
                  <span className="text-sm text-fg-3">{t('orderId')}</span>
                  <CopyValue
                    value={order.id}
                    copyLabel={t('copyId')}
                    copied={t('idCopied')}
                    valueClassName="text-xs text-fg-2"
                  />
                </div>
                {extra ? (
                  <div className="flex flex-wrap items-center justify-center gap-2 border-t border-line pt-4">{extra}</div>
                ) : null}
              </Panel>
            </>
          }
        >
          <Panel art={art.payments} title={t('summary')}>
            {/* The money as a receipt: the price, what came off, then what was charged and returned. */}
            <dl className="flex flex-col">
              {figures.map((figure) => (
                <div
                  key={figure.key}
                  className={
                    'flex items-start justify-between gap-4 ' +
                    (figure.key === 'paid' ? 'mt-1 border-t border-line pt-3.5 pb-1' : 'py-2')
                  }
                >
                  <dt className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={figure.key === 'paid' ? 'text-base font-semibold text-fg' : 'text-base text-fg-2'}>
                      {figure.label}
                    </span>
                    {figure.note ? <span className="text-sm text-fg-3">{figure.note}</span> : null}
                  </dt>
                  <dd
                    className={
                      'num shrink-0 ' +
                      (figure.key === 'paid' ? 'text-xl font-semibold tracking-tight ' : 'text-base font-medium ') +
                      (figure.tone ?? 'text-fg')
                    }
                  >
                    {figure.value}
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel
            title={t('history')}
            count={order.events.length || undefined}
            info={t('historyInfo')}
          >
            <OrderTimeline locale={locale} events={order.events} />
          </Panel>
        </PageColumns>
      </PageBody>
    </>
  );
}
