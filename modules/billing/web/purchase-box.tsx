'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ArrowRight, Lock, Tag, X } from 'lucide-react';
import {
  Alert,
  Checkbox,
  RadioGroup,
  RadioCard,
  FormRow,
  Button,
  buttonVariants,
  cn,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Fieldset,
  FieldsetLegend,
  IconButton,
  Input,
  LinkButton,
  toast,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { errorCode, errorText, money, uuid, type Locale } from './format';
import { usePublicSession } from '../../../platform/frame/public-account';

export type Offer = {
  actionVariant?: 'primary' | 'secondary';
  terms?: string;
  providerModes?: Partial<Record<'stripe' | 'grow', boolean>>;
  providers?: ('stripe' | 'grow')[];
  offerId?: string;
  recoveryEnabled?: boolean;
  netMinor?: number;
  taxMinor?: number;
  automaticTax?: boolean;
  courseId: string;
  title: string;
  amountMinor: number;
  originalMinor: number;
  discountMinor: number;
  currency: string;
  available: boolean;
  guestCheckout: boolean;
  testMode: boolean | null;
};

/**
 * One request key per checkout input and viewer, reused on network retries so a retry never
 * opens a second order, and replaced once that order can no longer be paid.
 */
function requestKey(input: object, fresh = false) {
  const id = 'courses.checkout:' + JSON.stringify(input);
  let key = fresh ? null : sessionStorage.getItem(id);
  if (!key) {
    key = uuid();
    sessionStorage.setItem(id, key);
  }
  return key;
}

type Person = { id: string; role: string };

/**
 * Who is signed in: the public page's shared session lookup, or the session endpoint when the box
 * is shown elsewhere. Undefined while loading, null when nobody.
 */
function useViewer() {
  const shared = usePublicSession();
  const [own, setOwn] = useState<Person | null | undefined>(undefined);
  useEffect(() => {
    if (shared !== false) return;
    let live = true;
    fetch('/api/auth/get-session', { credentials: 'same-origin', cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { user?: { id: string; role?: string } } | null) => {
        if (live) setOwn(body?.user ? { id: body.user.id, role: body.user.role ?? 'learner' } : null);
      })
      .catch(() => live && setOwn(null));
    return () => {
      live = false;
    };
  }, [shared]);
  if (shared === false) return own;
  if (shared === undefined) return undefined;
  return shared?.user ? { id: shared.user.id, role: shared.user.role ?? 'learner' } : null;
}

export function PurchaseBox({
  locale,
  offer: initial,
}: {
  locale: Locale;
  offer: Offer;
}) {
  const t = useTranslations('billing.slot');
  const doc = useTranslations('billing.document');
  const errors = useTranslations('billing.errors');
  const router = useRouter();
  const signIn = '/' + locale + '/sign-in?next=' + encodeURIComponent(usePathname());
  const person = useViewer();
  // The signed-in account keys the checkout, so a shared tab never reuses another person's order.
  const viewer = person?.id ?? null;
  const signedIn = !!person;
  const admin = person?.role === 'owner' || person?.role === 'admin';
  const loading = person === undefined;
  const [provider, setProvider] = useState<'stripe' | 'grow'>(initial.providers?.[0] ?? 'stripe');
  const [offer, setOffer] = useState(initial);
  const [coupon, setCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState(false);
  const client = () => api(window.location.origin).api.billing;
  const free = initial.originalMinor === 0;
  const actionVariant = initial.actionVariant ?? 'primary';
  const price = (minor: number) => (minor ? money(locale, minor, offer.currency) : t('free'));

  async function applyCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('coupon')).trim();
    if (!code) return;
    setPending(true);
    setCouponError(null);
    try {
      const response = await client().courses[':courseId'].offer.$get({
        param: { courseId: offer.courseId },
        query: { coupon: code },
      });
      if (!response.ok) return setCouponError(errorText(errors, await errorCode(response)));
      setOffer(await response.json());
      setCoupon(code.toUpperCase());
      toast.success(t('applied', { code: code.toUpperCase() }));
    } finally {
      setPending(false);
    }
  }
  function removeCoupon() {
    setOffer(initial);
    setCoupon(null);
  }
  async function buy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email =
      signedIn && !consent
        ? undefined
        : String(new FormData(event.currentTarget).get('email') ?? '').trim();
    const form = new FormData(event.currentTarget);
    const address =
      provider === 'grow' && offer.automaticTax
        ? {
            country: String(form.get('country')).toUpperCase(),
            postal_code: String(form.get('postal_code')),
            line1: String(form.get('line1')),
            city: String(form.get('city')),
            state: String(form.get('state') ?? ''),
          }
        : undefined;
    const contact =
      provider === 'grow'
        ? {
            fullName: String(form.get('growName')).trim(),
            phone: String(form.get('growPhone')).trim(),
          }
        : undefined;
    const input = {
      provider,
      address,
      offerId: offer.offerId,
      recoveryConsent: consent || undefined,
      courseId: offer.courseId,
      locale,
      email,
      coupon: coupon ?? undefined,
    };
    const start = (key: string) =>
      free
        ? client().enrol.$post({ json: { courseId: offer.courseId, locale, requestKey: key } })
        : client().checkout.$post({ json: { ...input, growContact: contact, requestKey: key } });
    setPending(true);
    setEmailError(null);
    try {
      let key = requestKey({
        ...input,
        free,
        viewer,
        resume: new URLSearchParams(location.search).has('resume'),
      });
      let response = await start(key);
      let order = response.ok ? await response.json() : null;
      // The earlier order for this input expired or was reversed, or the key belongs to another
      // input: start a new checkout once with a fresh key.
      const stale =
        (order && ['cancelled', 'refunded', 'disputed'].includes(order.status)) ||
        (!response.ok && response.status === 409 && (await errorCode(response.clone())) === 'request_key_conflict');
      if (stale) {
        key = requestKey(
          { ...input, free, viewer, resume: new URLSearchParams(location.search).has('resume') },
          true,
        );
        response = await start(key);
        order = response.ok ? await response.json() : null;
      }
      if (!response.ok || !order) {
        const code = await errorCode(response);
        if (code === 'already_enrolled') return router.refresh();
        if (code === 'coupon_unavailable') {
          removeCoupon();
          return setCouponError(errorText(errors, code));
        }
        if (!signedIn && (code === 'invalid_input' || code === 'identity_required'))
          return setEmailError(errorText(errors, code));
        return toast.error(errorText(errors, code));
      }
      sessionStorage.setItem('courses.order:' + order.orderId, key);
      if (order.checkoutUrl) window.location.assign(order.checkoutUrl);
      else router.push('/' + locale + '/checkout/' + order.orderId);
    } catch {
      toast.error(errorText(errors, 'internal_error'));
    } finally {
      setPending(false);
    }
  }

  if (!offer.available && !free)
    return admin ? (
      <Alert
        tone="warning"
        title={t('adminTitle')}
        action={
          <LinkButton variant="secondary" size="sm" href={'/' + locale + '/admin/payments'}>
            {t('connect')}
          </LinkButton>
        }
      >
        {t('adminText')}
      </Alert>
    ) : (
      <Alert tone="info" title={t('unavailableTitle')}>
        {t('unavailableText')}
      </Alert>
    );

  const needsSignIn = !signedIn && (free || offer.amountMinor === 0 || !offer.guestCheckout);
  return (
    <div data-slot="purchase" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <p className="num text-xl font-semibold tracking-tight text-fg sm:text-2xl">
          {offer.terms ?? price(offer.amountMinor)}
        </p>
        {offer.automaticTax && <p>{doc('stripeTax')}</p>}
        {!!offer.taxMinor && (
          <p>
            {doc('net')} {price(offer.netMinor ?? 0)} · {doc('tax')} {price(offer.taxMinor)}
          </p>
        )}
        {offer.discountMinor > 0 ? (
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-fg-3">
            <s className="num">
              {t('was', { price: money(locale, offer.originalMinor, offer.currency) })}
            </s>
            <span className="num text-success">
              {t('saving', { amount: money(locale, offer.discountMinor, offer.currency) })}
            </span>
          </p>
        ) : null}
      </div>

      {!free && !offer.offerId ? (
        coupon ? (
          <div className="flex items-center gap-2 text-sm text-fg-2">
            <Tag aria-hidden className="size-4 text-fg-3" />
            <span>{t('applied', { code: coupon })}</span>
            <IconButton label={t('remove')} onClick={removeCoupon}>
              <X aria-hidden />
            </IconButton>
          </div>
        ) : (
          <details onToggle={event => {
            if (event.currentTarget.open) event.currentTarget.querySelector('input')?.focus({ preventScroll: true });
          }}>
            <summary role="button" className={cn(buttonVariants({ variant: 'link', size: 'sm' }), 'cursor-pointer')}>
              <Tag aria-hidden />{t('haveCoupon')}
            </summary>
            <form onSubmit={applyCoupon} className="flex items-start gap-2">
              <Field invalid={couponError !== null} className="flex-1">
                <FieldLabel>{t('coupon')}</FieldLabel>
                <Input
                  name="coupon"
                  autoComplete="off"
                  spellCheck={false}
                  dir="ltr"
                  maxLength={40}
                />
                {couponError ? <FieldError match>{couponError}</FieldError> : null}
              </Field>
              <Button type="submit" variant="secondary" className="mt-6" disabled={pending}>
                {t('apply')}
              </Button>
            </form>
          </details>
        )
      ) : null}

      {loading ? (
        <Button variant={actionVariant} size="lg" block disabled>
          {free ? t('enrol') : t('buy')}
        </Button>
      ) : needsSignIn ? (
        <LinkButton variant={actionVariant} size="lg" block href={signIn}>
          {free || offer.amountMinor === 0 ? t('signInToEnrol') : t('signInToBuy')}
          <ArrowRight aria-hidden className="icon-dir" />
        </LinkButton>
      ) : (
        <form onSubmit={buy} className="flex flex-col gap-4">
          {!free && (offer.providers?.length ?? 0) > 1 && (
            <Fieldset>
              <FieldsetLegend>{t('method')}</FieldsetLegend>
              <RadioGroup
                aria-label={t('method')}
                value={provider}
                onValueChange={(v) => setProvider(v as typeof provider)}
              >
                {offer.providers!.map((p) => (
                  <RadioCard key={p} value={p} aria-label={t(p)} title={t(p)} />
                ))}
              </RadioGroup>
            </Fieldset>
          )}
          {provider === 'grow' && (
            <FormRow>
              <Field>
                <FieldLabel>{t('growName')}</FieldLabel>
                <Input name="growName" autoComplete="name" required maxLength={120} />
              </Field>
              <Field>
                <FieldLabel>{t('growPhone')}</FieldLabel>
                <Input
                  name="growPhone"
                  type="tel"
                  autoComplete="tel-national"
                  pattern="05[0-9]{8}"
                  required
                  dir="ltr"
                />
              </Field>
            </FormRow>
          )}
          {provider === 'grow' && offer.automaticTax && (
            <FormRow>
              {(['country', 'postal_code', 'city', 'line1', 'state'] as const).map((key) => (
                <Field key={key}>
                  <FieldLabel>{t(key)}</FieldLabel>
                  <Input
                    name={key}
                    required={key !== 'state'}
                    maxLength={key === 'country' ? 2 : 180}
                  />
                </Field>
              ))}
            </FormRow>
          )}
          {offer.recoveryEnabled && !free && (
            <label className="flex gap-2">
              <Checkbox checked={consent} onCheckedChange={setConsent} />
              {t('remind')}
            </label>
          )}
          {!signedIn || consent ? (
            <Field invalid={emailError !== null}>
              <FieldLabel>{t('email')}</FieldLabel>
              <Input name="email" type="email" required autoComplete="email" dir="ltr" />
              <FieldDescription>{t('emailHint')}</FieldDescription>
              {emailError ? <FieldError match>{emailError}</FieldError> : null}
            </Field>
          ) : null}
          <Button type="submit" variant={actionVariant} size="lg" block disabled={pending}>
            {free || offer.amountMinor === 0 ? t('enrol') : t('buy')}
            <ArrowRight aria-hidden className="icon-dir" />
          </Button>
        </form>
      )}

      {!free && offer.amountMinor > 0 ? (
        <p className="flex items-center justify-center gap-1.5 text-xs text-fg-3">
          <Lock aria-hidden className="size-3.5" />
          {provider === 'grow'
            ? t(offer.providerModes?.grow ? 'growTest' : 'growSecure')
            : offer.testMode
              ? t('testMode')
              : t('secure')}
        </p>
      ) : null}
    </div>
  );
}
