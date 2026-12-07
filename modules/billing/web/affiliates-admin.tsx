import { asc, eq } from 'drizzle-orm';
import { getTranslations } from 'next-intl/server';
import { EmptyState, PageBar, PageBody, Panel, StatRow, StatTile, art } from '@platform/ui';
import { db } from '../../../platform/db';
import { user } from '../../../platform/db/schema';
import { getSetting } from '../../../platform/settings';
import { requireViewer } from '../../../platform/frame';
import { billingAffiliates } from '../db/schema';
import { affiliateResults } from '../server/affiliates';
import { AffiliateTable, type AffiliateRow } from './affiliates-client';
import { AffiliateProgramme } from './selling-settings';
import { count, money, type Locale } from './format';

/**
 * The owner's affiliates: the programme in two count cards, how it works in its own numbers, then
 * each affiliate as a row (what they brought in, said in a sentence, and what they are owed) beside
 * the programme's terms.
 */
export async function AdminAffiliatesScreen({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: 'billing.selling' });
  const a = await getTranslations({ locale, namespace: 'billing.affiliatesAdmin' });
  const viewer = await requireViewer(locale, '/admin/affiliates');
  const owner = viewer.role === 'owner';
  const [profiles, settings, currency] = await Promise.all([
    db()
      .select({ id: user.id, name: user.name, email: user.email })
      .from(billingAffiliates)
      .innerJoin(user, eq(user.id, billingAffiliates.userId))
      .orderBy(asc(user.name)),
    getSetting('billing.selling'),
    getSetting('site.currency'),
  ]);
  const reports = await Promise.all(profiles.map(async (p) => ({ ...p, report: await affiliateResults(p.id) })));
  const rows: AffiliateRow[] = reports.flatMap(({ id, name, email, report }) => {
    const totals = report?.totals.length ? report.totals : [{ currency, sales: 0, earned: 0, paid: 0 }];
    return totals.map((row) => ({ key: id + ':' + row.currency, id, name, email, ...row }));
  });
  // Money in the school's currency leads the figures; other currencies stay in the list.
  const main = rows.filter((row) => row.currency === currency);
  const owed = main.reduce((sum, row) => sum + Math.max(0, row.earned - row.paid), 0);
  const sales = rows.reduce((sum, row) => sum + row.sales, 0);
  const paid = main.reduce((sum, row) => sum + row.paid, 0);
  const rate = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(settings.commissionBps / 100);
  // How the programme works, in its own numbers: three steps across the page.
  const steps = [
    { key: 'share', title: a('stepShare'), text: a('stepShareText') },
    { key: 'buy', title: a('stepBuy', { days: settings.affiliateDays }), text: a('stepBuyText') },
    { key: 'earn', title: a('stepEarn', { rate }), text: a('stepEarnText') },
  ];
  const how = (
    <section aria-labelledby="affiliates-how" className="flex h-full flex-col gap-4 rounded-lg bg-surface p-5 shadow-card">
      <h2 id="affiliates-how" className="text-md font-semibold text-fg">
        {a('howTitle')}
      </h2>
      <ol className="flex flex-1 flex-col justify-around gap-5">
        {steps.map((step, index) => (
          <li key={step.key} className="flex min-w-0 items-start gap-3">
            <span
              aria-hidden
              className="num flex size-8 shrink-0 items-center justify-center rounded-full bg-info-soft text-sm font-semibold text-info"
            >
              {count(locale, index + 1)}
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-base font-medium text-fg">{step.title}</span>
              <span className="text-sm text-fg-2">{step.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
  const stats = (
    // Two tiles of one shape: who the affiliates are, and the money (their sales, what is owed, what was paid out).
    <StatRow className="grid-cols-1 sm:grid-cols-2 xl:grid-cols-2">
      <StatTile
        label={a('statAffiliates')}
        detail={settings.affiliateEnabled ? a('open') : a('closed')}
        value={count(locale, profiles.length)}
      />
      <StatTile
        art={art.payments}
        label={a('statOwed')}
        detail={
          a('statSalesCount', { count: sales }) +
          ' · ' +
          (paid ? a('statPaid', { amount: money(locale, paid, currency) }) : a('statPaidNone'))
        }
        value={money(locale, owed, currency)}
        tone={owed > 0 ? 'warning' : 'default'}
      />
    </StatRow>
  );
  const list = rows.length ? (
    <AffiliateTable locale={locale} rows={rows} owner={owner} count={count(locale, profiles.length)} />
  ) : (
    <Panel>
      <EmptyState
        art={art.people}
        title={a('empty')}
        description={settings.affiliateEnabled ? a('emptyOpen') : a('emptyClosed')}
      />
    </Panel>
  );
  const aside = owner ? <AffiliateProgramme settings={settings} /> : null;
  return (
    <>
      <PageBar title={t('affiliate')} info={a('meta')} />
      <PageBody>
        {stats}
        {list}
        {/* How it works beside the terms it explains; both end together. */}
        <div className={'grid items-stretch gap-5 ' + (aside ? 'lg:grid-cols-[minmax(0,1fr)_22rem]' : '')}>
          {how}
          {aside ? (
            <aside aria-label={t('programme')} className="flex min-w-0 flex-col">
              {aside}
            </aside>
          ) : null}
        </div>
      </PageBody>
    </>
  );
}
