'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { HandCoins } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldLabel,
  Form,
  Input,
  Ltr,
  Panel,
  toast,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { errorCode, errorText, money, type Locale } from './format';

export type AffiliateRow = {
  key: string;
  id: string;
  name: string;
  email: string;
  currency: string;
  sales: number;
  earned: number;
  paid: number;
};

/**
 * The affiliates as rows of one list: who they are (the e-mail on its own line, never cut), what they
 * brought in as a sentence, and what they are owed at the end with the payout beside it.
 */
export function AffiliateTable({
  locale,
  rows,
  owner,
  count,
}: {
  locale: Locale;
  rows: AffiliateRow[];
  owner: boolean;
  count: string;
}) {
  const t = useTranslations('billing.selling');
  const a = useTranslations('billing.affiliatesAdmin');
  const [paying, setPaying] = useState<AffiliateRow | null>(null);
  return (
    <Panel flush title={a('listTitle')} count={count}>
      <ul aria-label={a('listTitle')} className="flex flex-col divide-y divide-line">
        {rows.map((r) => {
          const owed = r.earned - r.paid;
          const results = r.sales
            ? a('results', {
                sales: r.sales,
                earned: money(locale, r.earned, r.currency),
                paid: money(locale, r.paid, r.currency),
              })
            : a('noResults');
          return (
            <li
              key={r.key}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={r.name} decorative />
                <div className="flex min-w-0 flex-col">
                  <h3 className="text-base font-medium break-words text-fg">{r.name}</h3>
                  <span className="text-sm break-words text-fg-3">
                    <Ltr>{r.email}</Ltr>
                  </span>
                </div>
              </div>
              <p className="col-start-1 row-start-2 ps-12 text-sm text-fg-2 lg:col-start-2 lg:row-start-1 lg:ps-0">
                {results}
              </p>
              <div className="col-start-2 row-span-2 row-start-1 flex items-center justify-end gap-3 lg:col-start-3 lg:row-span-1">
                {owed > 0 ? (
                  <>
                    <span className="flex flex-col items-end">
                      <span className="num text-lg font-semibold text-warning">{money(locale, owed, r.currency)}</span>
                      <span className="text-xs text-fg-3">{a('owedLine')}</span>
                    </span>
                    {owner ? (
                      <Button variant="secondary" size="sm" onClick={() => setPaying(r)} aria-label={a('payoutFor', { name: r.name })}>
                        <HandCoins aria-hidden />
                        <span className="max-sm:sr-only">{t('payout')}</span>
                      </Button>
                    ) : null}
                  </>
                ) : (
                  <Badge tone="neutral">{r.sales ? a('settled') : a('nothingOwed')}</Badge>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <Dialog open={paying !== null} onOpenChange={(open) => !open && setPaying(null)}>
        {paying ? <PayoutDialog key={paying.key} locale={locale} row={paying} onDone={() => setPaying(null)} /> : null}
      </Dialog>
    </Panel>
  );
}

function PayoutDialog({ locale, row, onDone }: { locale: Locale; row: AffiliateRow; onDone: () => void }) {
  const t = useTranslations('billing.selling');
  const a = useTranslations('billing.affiliatesAdmin');
  const errors = useTranslations('billing.errors');
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const res = await api(location.origin).api.admin.billing.payouts.$post({
        json: {
          affiliateId: row.id,
          currency: row.currency,
          amount: String(data.get('amount')),
          reference: String(data.get('reference')),
        },
      });
      if (!res.ok) return toast.error(errorText(errors, await errorCode(res)));
      toast.success(a('recorded'));
      onDone();
      router.refresh();
    } catch {
      toast.error(errors('internal_error'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <DialogContent size="sm">
      <DialogHeader>
        <DialogTitle>{a('payoutTitle', { name: row.name })}</DialogTitle>
        <DialogDescription>{a('payoutText', { balance: money(locale, row.earned - row.paid, row.currency) })}</DialogDescription>
      </DialogHeader>
      <Form onSubmit={submit} className="gap-5">
        <DialogBody>
          <Field>
            <FieldLabel>{t('payoutAmount', { currency: row.currency })}</FieldLabel>
            <Input name="amount" inputMode="decimal" required dir="ltr" className="num w-36" autoFocus />
          </Field>
          <Field>
            <FieldLabel>{t('reference')}</FieldLabel>
            <Input name="reference" required maxLength={140} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button type="submit" variant="primary" size="lg" disabled={busy}>
            {t('payout')}
          </Button>
        </DialogFooter>
      </Form>
    </DialogContent>
  );
}
