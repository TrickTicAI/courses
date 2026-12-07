'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { OrderDocuments } from './order-documents';
import { Badge, Button, LinkButton, Ltr, Spinner, art, toast } from '@platform/ui';
import type { InterfaceLocale } from '../../../platform/i18n/locales';
import { LocalTime } from './local-time';
import { api } from '../../../platform/http/client';
import { money, errorCode, errorText, type Locale } from './format';

type State = {
  orderId: string;
  status: 'pending' | 'paid' | 'cancelled' | 'refunded' | 'disputed';
  claimable: boolean;
  kind: 'course' | 'bundle' | 'membership' | 'instalment';
  currency: string;
  taxMinor: number;
  netMinor: number;
  course: { id: string; slug: string; title: string };
  amountMinor: number;
  orderedAt: string;
};

function CheckoutResult({ title, art: picture, description, action, secondary, order }: {
  title: string;
  art?: string;
  description?: string;
  action: ReactNode;
  secondary?: ReactNode;
  /** Which order this is, quietly under the result, as a receipt names it. */
  order?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-5 py-8 text-center sm:px-8">
      {order ? <p className="text-sm text-fg-3">{order}</p> : null}
      {picture && <img src={picture} alt="" className="size-16 object-contain" />}
      <h1 className="text-xl font-semibold tracking-tight text-fg">{title}</h1>
      {description && <p className="max-w-prose text-base leading-relaxed text-fg-2">{description}</p>}
      <div className="mt-2 flex w-full justify-center">{action}</div>
      {secondary && <div className="mt-2 w-full border-t border-line pt-4">{secondary}</div>}
    </div>
  );
}

export function CheckoutStatus({
  locale,
  orderId,
  returned,
  claim,
  signedIn,
}: {
  locale: Locale;
  orderId: string;
  returned: 'success' | 'cancel' | null;
  claim: boolean;
  signedIn: boolean;
}) {
  const t = useTranslations('billing.checkout');
  const doc = useTranslations('billing.document');
  const statusLabel = useTranslations('billing.status');
  const errors = useTranslations('billing.errors');
  const [state, setState] = useState<State | null>(null);
  const [missing, setMissing] = useState(false);
  const [claiming, setClaiming] = useState(false);

  const load = useCallback(async () => {
    const key = sessionStorage.getItem('courses.order:' + orderId) ?? undefined;
    const response = await api(window.location.origin).api.billing.checkout[':orderId'].$get({
      param: { orderId },
      header: { 'x-checkout-key': key },
    });
    if (response.status === 404) return setMissing(true);
    if (!response.ok) return;
    setState((await response.json()) as State);
  }, [orderId]);

  useEffect(() => {
    void load();
  }, [load]);
  // While the payment is pending, ask again: quickly at first, then every ten seconds.
  useEffect(() => {
    if (state?.status !== 'pending' || returned === 'cancel') return;
    let delay = 1500;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      timer = setTimeout(async () => {
        await load();
        delay = Math.min(delay * 1.5, 10000);
        tick();
      }, delay);
    };
    tick();
    return () => clearTimeout(timer);
  }, [state?.status, returned, load]);

  const coursePage = state ? '/' + locale + '/courses/' + state.course.slug : '/' + locale;
  const signIn =
    '/' + locale + '/sign-in?next=' + encodeURIComponent('/' + locale + '/checkout/' + orderId + '?claim=existing');

  async function claimOrder() {
    setClaiming(true);
    try {
      const response = await api(window.location.origin).api.billing.checkout[':orderId'].claim.$post({
        param: { orderId },
        json: { locale },
      });
      if (!response.ok) return toast.error(errorText(errors, await errorCode(response)));
      toast.success(t('claimed'));
      await load();
    } finally {
      setClaiming(false);
    }
  }

  // An emailed claim link opened in another browser: the order shows once the buyer signs in.
  if (missing && claim && !signedIn)
    return (
      <CheckoutResult
        art={art.lock}
        title={t('claimTitle')}
        description={t('claimText')}
        action={
          <LinkButton variant="primary" size="lg" href={signIn}>
            {t('signIn')}
          </LinkButton>
        }
      />
    );
  if (missing)
    return (
      <CheckoutResult
        art={art.search}
        title={t('notFoundTitle')}
        description={t('notFoundText')}
        action={<LinkButton variant="primary" href={'/' + locale}>{t('home')}</LinkButton>}
      />
    );
  if (!state)
    return (
      <CheckoutResult
        title={t('pendingTitle')}
        action={<Spinner className="size-6" />}
      />
    );
  const course = state.course.title;
  const order = (
    <>
      {t('orderNumber')} <Ltr>{state.orderId.slice(0, 8).toUpperCase()}</Ltr>
      {' · '}
      <LocalTime value={state.orderedAt} locale={locale as InterfaceLocale} time={false} />
    </>
  );
  if (state.status === 'paid' && state.claimable && claim)
    return (
      <CheckoutResult
        order={order}
        art={art.lock}
        title={t('claimTitle')}
        description={t('claimText')}
        action={
          signedIn ? (
            <Button variant="primary" size="lg" art={art.cap} onClick={claimOrder} disabled={claiming}>
              {t('claim')}
            </Button>
          ) : (
            <LinkButton variant="primary" size="lg" href={signIn}>
              {t('signIn')}
            </LinkButton>
          )
        }
      />
    );
  if (state.status === 'paid')
    return (
      <CheckoutResult
        order={order}
        art={art.launch}
        title={t('paidTitle')}
        secondary={
          <div className="flex flex-col items-center gap-3">
            {state.amountMinor > 0 && (
              <dl className="grid w-full gap-2 text-sm">
                {([
                  ['net', state.netMinor],
                  ['tax', state.taxMinor],
                  ['total', state.amountMinor],
                ] as const).map(([label, amount]) => (
                  <div key={label} className="flex items-baseline justify-between gap-4">
                    <dt className="text-fg-2">{doc(label)}</dt>
                    <dd className="num font-medium text-fg">{money(locale, amount, state.currency)}</dd>
                  </div>
                ))}
              </dl>
            )}
            <OrderDocuments orderId={orderId} />
          </div>
        }
        description={
          state.claimable
            ? t('guestText', { course })
            : state.amountMinor
              ? t('paidText', { course })
              : t('freeText', { course })
        }
        action={
          state.claimable ? (
            <LinkButton variant="primary" size="lg" href={'/' + locale}>
              {t('home')}
            </LinkButton>
          ) : (
            <LinkButton
              variant="primary"
              size="lg"
              art={art.cap}
              href={
                state.kind === 'bundle' || state.kind === 'membership'
                  ? '/' + locale + '/my-courses'
                  : coursePage
              }
            >
              {state.kind === 'bundle' || state.kind === 'membership' ? t('library') : t('open')}
            </LinkButton>
          )
        }
      />
    );
  if (state.status === 'pending' && returned !== 'cancel')
    return (
      <CheckoutResult
        order={order}
        art={art.payments}
        title={t('pendingTitle')}
        description={t('pendingText')}
        action={<Spinner className="size-6" />}
        secondary={
          <LinkButton variant="plain" href={coursePage}>
            {t('back')}
          </LinkButton>
        }
      />
    );
  if (state.status === 'pending' || state.status === 'cancelled')
    return (
      <CheckoutResult
        order={order}
        art={art.unplugged}
        title={returned === 'cancel' ? t('leftTitle') : t('cancelledTitle')}
        description={returned === 'cancel' ? t('leftText') : t('cancelledText')}
        action={
          <LinkButton variant="primary" size="lg" href={coursePage}>
            {t('back')}
          </LinkButton>
        }
      />
    );
  return (
    <CheckoutResult
      order={order}
      art={art.payments}
      title={state.status === 'refunded' ? t('refundedTitle') : t('disputedTitle')}
      description={
        state.status === 'refunded' ? t('refundedText', { course }) : t('disputedText', { course })
      }
      secondary={
        <div className="flex flex-col items-center gap-3">
          {state.amountMinor > 0 && (
            <dl className="grid w-full gap-2 text-sm">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="flex min-w-0 items-center gap-2 text-fg-2">
                  <span className="truncate">{course}</span>
                  <Badge tone={state.status === 'refunded' ? 'neutral' : 'warning'}>{statusLabel(state.status)}</Badge>
                </dt>
                <dd className="num font-medium text-fg-3 line-through">{money(locale, state.amountMinor, state.currency)}</dd>
              </div>
            </dl>
          )}
          <OrderDocuments orderId={orderId} />
        </div>
      }
      action={
        // Access has ended, so the way on is the learner's own courses; the course itself
        // (to buy it again) is the quieter link.
        <div className="flex flex-col items-center gap-2">
          <LinkButton variant="primary" size="lg" href={'/' + locale + '/my-courses'}>
            {t('library')}
          </LinkButton>
          <LinkButton variant="plain" href={coursePage}>
            {t('back')}
          </LinkButton>
        </div>
      }
    />
  );
}
