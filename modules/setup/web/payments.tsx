'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Check } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  ChoiceCard,
  Field,
  FieldError,
  FieldGrid,
  FieldLabel,
  Form,
  InfoTip,
  Input,
  Ltr,
  ServiceMark,
  Switch,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin, type ApiFailure } from '../../../platform/http/browser';

type Provider = 'grow' | 'stripe';

/**
 * The payments step: Grow (Israeli cards and Bit) and Stripe as two equal choices, Grow first for a
 * school that charges in shekels or speaks Hebrew. The chosen one's keys open under the cards; the
 * wizard's footer saves them, and "Skip for now" leaves both for later.
 */
export function PaymentsStep({
  formId,
  next,
  stripe,
  grow,
  growFirst,
  stripeForm,
}: {
  formId: string;
  next?: string;
  stripe: boolean;
  grow: boolean;
  growFirst: boolean;
  /** Stripe's keys form, from the settings module (rendered by the page, so no server code reaches this file). */
  stripeForm: React.ReactNode;
}) {
  const t = useTranslations('setup.payments');
  const order: Provider[] = growFirst ? ['grow', 'stripe'] : ['stripe', 'grow'];
  const [chosen, choose] = useState<Provider>(grow && !stripe ? 'grow' : stripe && !grow ? 'stripe' : order[0]!);
  const connected = { grow, stripe };
  const card = (provider: Provider) => {
    const on = provider === chosen;
    return (
      <ChoiceCard
        key={provider}
        mark={<ServiceMark service={provider} size="lg" decorative />}
        title={t(`${provider}.name`)}
        line={t(`${provider}.line`)}
        recommended={provider === order[0] && growFirst ? t('recommended') : undefined}
        state={
          connected[provider] ? (
            <Badge tone="success" dot>
              {t('connected')}
            </Badge>
          ) : undefined
        }
        selected={on}
        footer={
          <Button
            type="button"
            variant={on ? 'secondary' : 'ghost'}
            aria-pressed={on}
            onClick={() => choose(provider)}
            className="w-full"
          >
            {on ? <Check aria-hidden /> : null}
            {t(on ? 'chosen' : 'choose', { name: t(`${provider}.name`) })}
          </Button>
        }
      >
        <ul className="flex flex-col gap-1.5 text-sm text-fg-2">
          {(['a', 'b'] as const).map((point) => (
            <li key={point} className="flex items-start gap-2">
              <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
              {t(`${provider}.${point}`)}
            </li>
          ))}
        </ul>
      </ChoiceCard>
    );
  };
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2">{order.map(card)}</div>
      <div className="border-t border-line pt-5">
        {chosen === 'stripe' ? (
          stripeForm
        ) : (
          <GrowForm formId={formId} next={next} connected={grow} />
        )}
      </div>
    </div>
  );
}

/** Grow's merchant user ID and payment page code, saved through billing's admin endpoint. */
function GrowForm({ formId, next, connected }: { formId: string; next?: string; connected: boolean }) {
  const t = useTranslations('setup.payments.grow');
  const errors = useTranslations('accounts');
  const router = useRouter();
  const [sandbox, setSandbox] = useState(true);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setFailure(null);
    const result = await call(
      api(origin()).api.admin.billing.grow.$put({
        json: { keys: { userId: String(data.get('userId')).trim(), pageCode: String(data.get('pageCode')).trim(), sandbox } },
      }),
    );
    setPending(false);
    if (!result.ok) return setFailure(result);
    if (next) router.push(next);
    router.refresh();
  }
  return (
    <Form method="post" id={formId} onSubmit={submit} className="gap-5">
      {connected ? (
        <Alert tone="success" title={t('connectedTitle')}>
          {t('connectedText')}
        </Alert>
      ) : null}
      <FieldGrid>
        <Field>
          <span className="flex min-h-6 items-center gap-1">
            <FieldLabel>{t('userId')}</FieldLabel>
            <InfoTip about={t('userId')}>{t('where')}</InfoTip>
          </span>
          <Input name="userId" required maxLength={128} dir="ltr" autoComplete="off" className="num text-start" />
          <FieldError match="valueMissing">{t('userIdMissing')}</FieldError>
        </Field>
        <Field>
          <span className="flex min-h-6 items-center gap-1">
            <FieldLabel>{t('pageCode')}</FieldLabel>
            <InfoTip about={t('pageCode')}>{t('where')}</InfoTip>
          </span>
          <Input name="pageCode" type="password" required maxLength={128} dir="ltr" autoComplete="new-password" className="text-start" />
          <FieldError match="valueMissing">{t('pageCodeMissing')}</FieldError>
        </Field>
        <Field className="flex-row items-center gap-3 sm:col-span-2">
          <span className="flex min-w-0 flex-1 items-center gap-1">
            <FieldLabel>{t('sandbox')}</FieldLabel>
            <InfoTip about={t('sandbox')}>{t('sandboxText')}</InfoTip>
          </span>
          <Switch checked={sandbox} onCheckedChange={setSandbox} aria-label={t('sandbox')} />
        </Field>
      </FieldGrid>
      {failure ? (
        <Alert tone="danger" title={errors.has('errors.' + failure.code) ? errors('errors.' + failure.code) : errors('errors.internal_error')}>
          {failure.requestId ? (
            <span className="text-xs">
              {errors('ui.reference')} <Ltr>{failure.requestId}</Ltr>
            </span>
          ) : null}
        </Alert>
      ) : null}
      {pending ? <span className="sr-only" role="status">{t('saving')}</span> : null}
    </Form>
  );
}
