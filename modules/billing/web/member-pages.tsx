import { and, asc, desc, eq } from 'drizzle-orm';
import { getTranslations } from 'next-intl/server';
import {
  AccountCard,
  Badge,
  Card,
  StatTile,
  PageBar,
  PageBody,
  Panel,
  EmptyState,
  LinkButton,
  Field,
  FieldLabel,
  Input,
  Ltr,
  art,
} from '@platform/ui';
import { db } from '../../../platform/db';
import { orders, user } from '../../../platform/db/schema';
import { getSetting } from '../../../platform/settings';
import { bootstrap } from '../../../platform/settings/bootstrap';
import { requireViewer } from '../../../platform/frame';
import { billingAffiliates, billingPlans, billingPayments } from '../db/schema';
import { affiliateResults } from '../server/affiliates';
import { ManagePlan, JoinAffiliate, RecordPayout, ReferralLink } from './member-actions';
import { money, date, type Locale } from './format';
/** The learner's memberships and instalment plans: one card each, with its state and what they can do. */
export async function MyPlans({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'billing.selling' }),
    viewer = await requireViewer(locale, '/memberships');
  const rows = await db()
    .select({
      id: orders.id,
      title: billingPayments.title,
      kind: billingPayments.kind,
      plan: billingPlans,
    })
    .from(orders)
    .innerJoin(billingPlans, eq(orders.id, billingPlans.orderId))
    .innerJoin(billingPayments, eq(orders.id, billingPayments.orderId))
    .where(and(eq(orders.userId, viewer.id), eq(orders.status, 'paid')))
    .orderBy(desc(orders.createdAt));
  if (!rows.length)
    return (
      <Card className="py-4">
        <EmptyState
          size="sm"
          headingLevel={2}
          title={t('noPlans')}
          description={t('noPlansText')}
          art={art.ticket}
          action={
            <LinkButton variant="primary" href={'/' + locale + '/offers'}>
              {t('offers')}
            </LinkButton>
          }
        />
      </Card>
    );
  return (
    <ul className="flex flex-col gap-4">
      {rows.map((r) => {
        const state = r.plan.endedAt ? 'ended' : r.plan.cancelAt ? 'ending' : 'active';
        return (
          <li key={r.id}>
            <AccountCard
              art={r.kind === 'membership' ? art.ticket : art.payments}
              title={r.title}
              description={
                state === 'ended'
                  ? t('ended')
                  : state === 'ending'
                    ? t('ends', { date: date(locale, r.plan.cancelAt!) })
                    : r.plan.paidThrough
                      ? t('paidThrough', { date: date(locale, r.plan.paidThrough) })
                      : t('active')
              }
              action={
                <div className="flex flex-wrap justify-end gap-2">
                  <Badge>{t(r.kind === 'membership' ? 'membership' : 'instalment')}</Badge>
                  <Badge tone={state === 'active' ? 'success' : state === 'ending' ? 'warning' : undefined}>
                    {t(state === 'active' ? 'active' : state === 'ending' ? 'ending' : 'ended')}
                  </Badge>
                </div>
              }
              footer={
                r.kind === 'membership' && !r.plan.endedAt ? (
                  <ManagePlan orderId={r.id} locale={locale} cancelling={!!r.plan.cancelAt} />
                ) : undefined
              }
            />
          </li>
        );
      })}
    </ul>
  );
}

/** The learner's own affiliate programme: their link and what it has earned, or the way to join. */
export async function MyAffiliate({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'billing.selling' }),
    viewer = await requireViewer(locale, '/affiliates');
  const enabled = (await getSetting('billing.selling')).affiliateEnabled;
  const report = await affiliateResults(viewer.id);
  // A closed programme says so to everyone. Its links no longer earn, so a member keeps only
  // what they earned and were paid.
  const closed = (
    <Card className="py-4">
      <EmptyState size="sm" headingLevel={2} art={art.people} title={t('disabled')} description={t('disabledText')} />
    </Card>
  );
  if (!report)
    return enabled ? (
      <Card className="py-4">
        <EmptyState size="sm" headingLevel={2} art={art.people} title={t('joinTitle')} description={t('joinText')} action={<JoinAffiliate />} />
      </Card>
    ) : (
      closed
    );
  const link = new URL('/api/billing/referral/' + report.code + '?locale=' + locale, bootstrap().APP_URL).href;
  if (!enabled && !report.totals.length) return closed;
  return (
    <>
      {enabled ? (
        <AccountCard art={art.people} title={t('shareTitle')} description={t('shareText')}>
          <ReferralLink value={link} />
        </AccountCard>
      ) : (
        closed
      )}
      {report.totals.length ? (
        report.totals.map((row) => (
          <section key={row.currency} aria-label={t('results', { currency: row.currency })} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile label={t('sales')} value={<Ltr>{String(row.sales)}</Ltr>} />
            <StatTile label={t('earned')} value={<Ltr>{money(locale, row.earned, row.currency)}</Ltr>} />
            <StatTile label={t('paid')} value={<Ltr>{money(locale, row.paid, row.currency)}</Ltr>} />
            <StatTile label={t('balance')} value={<Ltr>{money(locale, row.earned - row.paid, row.currency)}</Ltr>} />
          </section>
        ))
      ) : (
        <Card className="py-4">
          <EmptyState size="sm" headingLevel={2} art={art.payments} title={t('noSales')} description={t('noSalesText')} />
        </Card>
      )}
    </>
  );
}

export async function AffiliateScreen({ locale, admin }: { locale: Locale; admin?: boolean }) {
  const t = await getTranslations({ locale, namespace: 'billing.selling' }),
    viewer = await requireViewer(locale, admin ? '/admin/affiliates' : '/affiliates');
  const owner = admin && viewer.role === 'owner';
  const profiles = admin
    ? await db()
        .select({ id: user.id, name: user.name })
        .from(billingAffiliates)
        .innerJoin(user, eq(user.id, billingAffiliates.userId))
        .orderBy(asc(user.name))
    : [{ id: viewer.id, name: viewer.name }];
  const enabled = (await getSetting('billing.selling')).affiliateEnabled;
  const entries = await Promise.all(
    profiles.map(async (p) => ({ ...p, report: await affiliateResults(p.id) })),
  );
  return (
    <>
      <PageBar title={t(admin ? 'affiliate' : 'myAffiliate')} />
      <PageBody>
        {!entries.length && <EmptyState art={art.payments} title={t('noSales')} />}
        {entries.map(({ id, name, report }) =>
          report ? (
            <Panel key={id} title={name} art={art.payments}>
              {!admin && (
                <Field>
                  <FieldLabel>{t('link')}</FieldLabel>
                  <Input
                    readOnly
                    dir="ltr"
                    value={
                      new URL(
                        '/api/billing/referral/' + report.code + '?locale=' + locale,
                        bootstrap().APP_URL,
                      ).href
                    }
                  />
                </Field>
              )}
              {report.totals.length ? (
                report.totals.map((row) => (
                  <div key={row.currency} className="flex flex-col gap-3">
                    <dl className="flex flex-wrap gap-5">
                      {(
                        [
                          ['sales', String(row.sales)],
                          ['earned', money(locale, row.earned, row.currency)],
                          ['paid', money(locale, row.paid, row.currency)],
                          ['balance', money(locale, row.earned - row.paid, row.currency)],
                        ] as const
                      ).map(([label, v]) => (
                        <div key={label}>
                          <dt>{t(label)}</dt>
                          <dd>
                            <Ltr>{v}</Ltr>
                          </dd>
                        </div>
                      ))}
                    </dl>
                    {owner && row.earned > row.paid && (
                      <RecordPayout affiliateId={id} currency={row.currency} />
                    )}
                  </div>
                ))
              ) : (
                <p>{t('noSales')}</p>
              )}
            </Panel>
          ) : (
            <Panel title={t('myAffiliate')} key={id}>
              {enabled ? <JoinAffiliate /> : <p>{t('disabled')}</p>}
            </Panel>
          ),
        )}
      </PageBody>
    </>
  );
}
