'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Copy } from 'lucide-react';
import { Alert, Button, Field, FieldLabel, Form, FormRow, Input, toast } from '@platform/ui';
import { api } from '../../../platform/http/client';
import { errorCode, errorText, type Locale } from './format';
function useAction() {
  const errors = useTranslations('billing.errors'),
    router = useRouter(),
    [busy, setBusy] = useState(false);
  async function run(
    request: () => Promise<Response>,
    done?: (res: Response) => Promise<void> | void,
  ) {
    setBusy(true);
    try {
      const res = await request();
      if (!res.ok) return toast.error(errorText(errors, await errorCode(res)));
      if (done) await done(res);
      router.refresh();
    } catch {
      toast.error(errors('internal_error'));
    } finally {
      setBusy(false);
    }
  }
  return { run, busy };
}
export function ManagePlan({
  orderId,
  locale,
  cancelling,
}: {
  orderId: string;
  locale: Locale;
  cancelling: boolean;
}) {
  const t = useTranslations('billing.selling'),
    { run, busy } = useAction();
  function act(cancel: boolean) {
    return run(
      () =>
        api(location.origin).api.billing.plans[':orderId'].manage.$post({
          param: { orderId },
          json: { locale, cancel },
        }),
      async (res) => {
        const data = await res.json();
        if (data.url) location.assign(data.url);
      },
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" disabled={busy} onClick={() => act(false)}>
        {t('manage')}
      </Button>
      {!cancelling && (
        <Button variant="danger-ghost" disabled={busy} onClick={() => act(true)}>
          {t('cancel')}
        </Button>
      )}
    </div>
  );
}
export function OverrideAccess({ orderId, enabled }: { orderId: string; enabled: boolean }) {
  const t = useTranslations('billing.selling'),
    { run, busy } = useAction();
  return (
    <Button
      variant="secondary"
      disabled={busy}
      onClick={() =>
        run(() =>
          api(location.origin).api.admin.billing.orders[':orderId'].override.$post({
            param: { orderId },
            json: { keepAccess: !enabled },
          }),
        )
      }
    >
      {t(enabled ? 'restore' : 'override')}
    </Button>
  );
}
export function JoinAffiliate() {
  const t = useTranslations('billing.selling'),
    { run, busy } = useAction();
  return (
    <Button
      variant="primary"
      disabled={busy}
      onClick={() => run(() => api(location.origin).api.billing.affiliates.$post())}
    >
      {t('join')}
    </Button>
  );
}
export function RecordPayout({ affiliateId, currency }: { affiliateId: string; currency: string }) {
  const t = useTranslations('billing.selling'),
    { run, busy } = useAction();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget,
      data = new FormData(form);
    return run(
      () =>
        api(location.origin).api.admin.billing.payouts.$post({
          json: {
            affiliateId,
            currency,
            amount: String(data.get('amount')),
            reference: String(data.get('reference')),
          },
        }),
      () => form.reset(),
    );
  }
  return (
    <Form onSubmit={submit}>
      <FormRow>
        <Field>
          <FieldLabel>{t('payoutAmount', { currency })}</FieldLabel>
          <Input name="amount" inputMode="decimal" required />
        </Field>
        <Field>
          <FieldLabel>{t('reference')}</FieldLabel>
          <Input name="reference" required maxLength={140} />
        </Field>
      </FormRow>
      <Button type="submit" variant="secondary" disabled={busy}>
        {t('payout')}
      </Button>
    </Form>
  );
}
export function Unsubscribe({ token }: { token: string }) {
  const t = useTranslations('billing.selling'),
    { run, busy } = useAction(),
    [saved, setSaved] = useState(false);
  return saved ? (
    <Alert tone="success" title={t('unsubDone')} />
  ) : (
    <Button
      variant="danger"
      size="lg"
      block
      disabled={busy}
      onClick={() =>
        run(
          () =>
            api(location.origin).api.billing.recovery[':token'].unsubscribe.$post({
              param: { token },
            }),
          () => setSaved(true),
        )
      }
    >
      {t('unsub')}
    </Button>
  );
}

export function ReportDispute({ orderId }: { orderId: string }) {
  const t = useTranslations('billing.grow'),
    { run, busy } = useAction();
  return (
    <Form
      onSubmit={(e) => {
        e.preventDefault();
        const reference = String(new FormData(e.currentTarget).get('case'));
        void run(() =>
          api(location.origin).api.admin.billing.orders[':orderId']['grow-dispute'].$post({
            param: { orderId },
            json: { reference },
          }),
        );
      }}
    >
      <Field>
        <FieldLabel>{t('case')}</FieldLabel>
        <Input name="case" maxLength={120} required />
      </Field>
      <Button variant="secondary" type="submit" disabled={busy}>
        {t('dispute')}
      </Button>
    </Form>
  );
}

/** The learner's referral link, read only, with a button that copies it. */
export function ReferralLink({ value }: { value: string }) {
  const t = useTranslations('billing.selling');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t('linkCopied'));
    } catch {
      toast.error(t('copyFailed'));
    }
  }
  return (
    <Field>
      <FieldLabel>{t('link')}</FieldLabel>
      <div className="flex gap-2">
        <Input readOnly dir="ltr" value={value} className="min-w-0 flex-1" onFocus={(e) => e.currentTarget.select()} />
        <Button variant="secondary" onClick={copy}>
          <Copy aria-hidden />
          {t('copyLink')}
        </Button>
      </div>
    </Field>
  );
}
