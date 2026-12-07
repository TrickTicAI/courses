import { sql } from 'drizzle-orm';
import { db } from '../../../platform/db';
import { orders } from '../../../platform/db/schema';
import { billingOrderCourses, billingPayments, billingPlans, type Period } from '../../billing';
export async function sellingMetrics(period: Period) {
  const from = period.from.toISOString(),
    to = period.to.toISOString();
  const course = period.courseId
    ? sql`and (o.course_id=${period.courseId} or exists(select 1 from ${billingOrderCourses} oc where oc.order_id=coalesce(p.plan_order_id,o.id) and oc.course_id=${period.courseId}))`
    : sql``;
  const [sales, plans] = await Promise.all([
    db().execute<{
      currency: string;
      net: number;
      tax: number;
      total: number;
      bundles: number;
      plans: number;
      affiliateSales: number;
      recovered: number;
    }>(sql`
      with sales as (
        select o.currency,p.kind,p.affiliate_id,p.recovered_from,o.amount_minor-p.reversed_minor as gross,
          p.tax_minor-coalesce(round(p.tax_minor::numeric*p.reversed_minor/nullif(o.amount_minor,0)),0) as tax
        from ${orders} o join ${billingPayments} p on o.id=p.order_id
        where p.paid_at >= ${from} and p.paid_at < ${to} ${course})
      select currency,sum(gross-tax)::float8 as net,sum(tax)::float8 as tax,sum(gross)::float8 as total,
        count(*) filter(where kind='bundle' and gross>0)::int as bundles,
        count(*) filter(where kind in ('membership','instalment') and gross>0)::int as plans,
        count(*) filter(where affiliate_id is not null and gross>0)::int as "affiliateSales",
        count(distinct recovered_from) filter(where gross>0)::int as recovered from sales group by currency order by currency`),
    db().execute<{ currency: string; active: number; churn: number; mrr: number }>(sql`
      with plans as (
       select o.currency,o.user_id,p.paid_at,p.interval,o.amount_minor-p.tax_minor as net,least(s.ended_at,s.cancel_at) as ending
       from ${billingPlans} s join ${billingPayments} p on p.order_id=s.order_id join ${orders} o on o.id=p.order_id
       where p.kind='membership' and p.paid_at < ${to} ${course})
      select currency,count(distinct user_id) filter(where ending is null or ending>=${to})::int as active,
        count(*) filter(where ending>=${from} and ending<${to})::int as churn,
        coalesce(round(sum(case when interval='year' then net::numeric/12 else net end) filter(where ending is null or ending>=${to})),0)::float8 as mrr
      from plans group by currency order by currency`),
  ]);
  return { sales: sales.rows, subscriptions: plans.rows };
}
