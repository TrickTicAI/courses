'use client';

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Check, Copy, KeyRound, PlugZap, Settings2, Unplug } from 'lucide-react';
import {
  Accordion,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
  Alert,
  Badge,
  Button,
  ChoiceCard,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  FieldLabel,
  Form,
  InfoTip,
  Input,
  Ltr,
  Sheet,
  SheetContent,
  SheetTrigger,
  ServiceMark,
  Switch,
  art,
  toast,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { errorCode, errorText } from './format';
import type { Provider } from './provider-order';

type Connection = { configured: boolean; testMode: boolean | null; webhookUrl: string };
type Grow = { connected: boolean; sandbox: boolean | null };

function useWide() {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 40rem)');
    const update = () => setWide(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
}

/** A label with its ⓘ on one line, so fields with and without an explanation line up. */
function Label({ text, info }: { text: string; info?: string }) {
  return (
    <span className="flex min-h-6 items-center gap-1">
      <FieldLabel>{text}</FieldLabel>
      {info ? <InfoTip about={text}>{info}</InfoTip> : null}
    </span>
  );
}

/** What a provider offers, as a short ticked list. */
function Offers({ items }: { items: string[] }) {
  return (
    <ul className="flex flex-col gap-2 border-t border-line pt-4">
      {items.map((item) => (
        <li key={item} className="flex items-center gap-2 text-sm text-fg-2">
          <Check aria-hidden className="size-4 shrink-0 text-success" />
          {item}
        </li>
      ))}
    </ul>
  );
}

/**
 * The payment providers as equal choices side by side, in the order the school's currency and
 * language call for. Each card shows its state and opens its own connection sheet.
 */
/** What connecting a provider asks for, so the card says it before its button. */
function Needs({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-md bg-surface-2 px-4 py-3">
      <KeyRound aria-hidden className="mt-0.5 size-4 shrink-0 text-fg-2" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-medium text-fg">{title}</span>
        <span className="text-sm text-fg-2">{children}</span>
      </span>
    </div>
  );
}

export function PaymentProviders({
  order,
  stripe,
  grow,
  owner,
  events,
}: {
  order: Provider[];
  stripe: Connection;
  grow: Grow;
  owner: boolean;
  events: string[];
}) {
  const cards = {
    stripe: <StripeCard key="stripe" initial={stripe} owner={owner} events={events} />,
    grow: <GrowCard key="grow" state={grow} owner={owner} />,
  };
  return <div className="grid items-stretch gap-5 md:grid-cols-2">{order.map((provider) => cards[provider])}</div>;
}

function StripeCard({ initial, owner, events }: { initial: Connection; owner: boolean; events: string[] }) {
  const t = useTranslations('billing.payments');
  const errors = useTranslations('billing.errors');
  const router = useRouter();
  const wide = useWide();
  const [state, setState] = useState(initial);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<'save' | 'verify' | 'disconnect' | null>(null);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const client = () => api(window.location.origin).api.admin.billing;

  async function failed(response: Response) {
    toast.error(errorText(errors, await errorCode(response)));
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending('save');
    try {
      const response = await client().connection.$put({
        json: {
          keys: {
            secretKey: String(data.get('secretKey')).trim(),
            webhookSecret: String(data.get('webhookSecret')).trim(),
          },
        },
      });
      if (!response.ok) return failed(response);
      setState(await response.json());
      form.reset();
      toast.success(t('saved'));
      router.refresh();
    } finally {
      setPending(null);
    }
  }
  async function verify() {
    setPending('verify');
    try {
      const response = await client().connection.check.$post();
      if (!response.ok) return failed(response);
      const result = await response.json();
      if (result.connected) toast.success(t('verified'));
      else toast.error(t('verifyFailed'));
    } finally {
      setPending(null);
    }
  }
  async function disconnect() {
    setPending('disconnect');
    try {
      const response = await client().connection.$put({ json: { keys: null } });
      if (!response.ok) return failed(response);
      setState(await response.json());
      setDisconnectOpen(false);
      setOpen(false);
      toast.success(t('disconnected'));
      router.refresh();
    } finally {
      setPending(null);
    }
  }
  async function copy() {
    await navigator.clipboard.writeText(state.webhookUrl);
    toast.success(t('copied'));
  }
  const badge = !state.configured ? (
    <Badge tone="neutral">{t('notConnected')}</Badge>
  ) : state.testMode ? (
    <Badge tone="warning" dot>
      {t('testBadge')}
    </Badge>
  ) : (
    <Badge tone="success" dot>
      {t('liveBadge')}
    </Badge>
  );
  return (
    <ChoiceCard
      mark={<ServiceMark service="stripe" size="lg" decorative />}
      title="Stripe"
      line={t('stripeLine')}
      state={badge}
      footer={
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger
            render={<Button variant={state.configured ? 'secondary' : 'primary'} art={state.configured ? undefined : art.payments} className="max-sm:w-full" />}
          >
            {state.configured ? <Settings2 aria-hidden /> : null}
            {state.configured ? t('manageStripe') : t('connectStripe')}
          </SheetTrigger>
          <SheetContent side={wide ? 'end' : 'bottom'} title="Stripe" description={t('keysText')}>
            <div className="flex flex-col gap-6">
              {!owner ? (
                <Alert tone="info" title={t('ownerOnly')} />
              ) : (
                <Form onSubmit={save} aria-label={t('keysTitle')} className="gap-4">
                  <Field>
                    <Label text={t('secretKey')} info={t('secretKeyHint')} />
                    <Input
                      name="secretKey"
                      type="password"
                      required
                      autoComplete="off"
                      spellCheck={false}
                      pattern="(sk|rk)_(test|live)_[A-Za-z0-9_]+"
                      placeholder={state.configured ? '••••••••' : 'sk_live_…'}
                      dir="ltr"
                    />
                  </Field>
                  <Field>
                    <Label text={t('webhookSecret')} info={t('webhookSecretHint')} />
                    <Input
                      name="webhookSecret"
                      type="password"
                      required
                      autoComplete="off"
                      spellCheck={false}
                      pattern="whsec_[A-Za-z0-9_]+"
                      placeholder={state.configured ? '••••••••' : 'whsec_…'}
                      dir="ltr"
                    />
                  </Field>
                  <Button type="submit" variant="primary" size="lg" block disabled={pending !== null}>
                    {t('save')}
                  </Button>
                </Form>
              )}
              <section aria-labelledby="stripe-webhook" className="flex flex-col gap-2 border-t border-line pt-5">
                <span className="flex items-center gap-1">
                  <h3 id="stripe-webhook" className="text-sm font-medium text-fg">
                    {t('webhookTitle')}
                  </h3>
                  <InfoTip about={t('webhookTitle')}>{t('webhookText')}</InfoTip>
                </span>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-md bg-surface-2 px-3 py-2 text-sm text-fg" title={state.webhookUrl}>
                    <Ltr>{state.webhookUrl}</Ltr>
                  </code>
                  <Button type="button" variant="secondary" size="sm" onClick={copy}>
                    <Copy aria-hidden />
                    {t('copy')}
                  </Button>
                </div>
                <Accordion>
                  <AccordionItem value="events">
                    <AccordionTrigger meta={events.length} className="py-2 text-sm">
                      {t('events')}
                    </AccordionTrigger>
                    <AccordionPanel>
                      <ul className="flex flex-wrap gap-1.5">
                        {events.map((name) => (
                          <li key={name}>
                            <code className="rounded-sm bg-surface-2 px-2 py-1 text-xs text-fg-2">
                              <Ltr>{name}</Ltr>
                            </code>
                          </li>
                        ))}
                      </ul>
                    </AccordionPanel>
                  </AccordionItem>
                </Accordion>
              </section>
              {state.configured ? (
                <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
                  <Button type="button" variant="secondary" onClick={verify} disabled={pending !== null}>
                    <PlugZap aria-hidden />
                    {t('verify')}
                  </Button>
                  {owner ? (
                    <Dialog open={disconnectOpen} onOpenChange={setDisconnectOpen}>
                      <DialogTrigger render={<Button type="button" variant="danger" className="ms-auto" />}>
                        <Unplug aria-hidden />
                        {t('disconnect')}
                      </DialogTrigger>
                      <DialogContent size="sm">
                        <DialogHeader>
                          <DialogTitle>{t('disconnectTitle')}</DialogTitle>
                        </DialogHeader>
                        <DialogBody>
                          <DialogDescription>{t('disconnectText')}</DialogDescription>
                        </DialogBody>
                        <DialogFooter>
                          <Button variant="danger" size="lg" block onClick={disconnect} disabled={pending !== null}>
                            {t('disconnectConfirm')}
                          </Button>
                        </DialogFooter>
                      </DialogContent>
                    </Dialog>
                  ) : null}
                </div>
              ) : null}
            </div>
          </SheetContent>
        </Sheet>
      }
    >
      <Offers items={[t('stripeOffer1'), t('stripeOffer2'), t('stripeOffer3')]} />
      {!state.configured ? <Needs title={t('needTitle')}>{t('stripeNeed')}</Needs> : null}
      {state.configured && state.testMode ? (
        <Alert tone="info" title={t('testTitle')}>
          {t('testText')}
        </Alert>
      ) : null}
    </ChoiceCard>
  );
}

function GrowCard({ state, owner }: { state: Grow; owner: boolean }) {
  const t = useTranslations('billing.grow');
  const p = useTranslations('billing.payments');
  const errors = useTranslations('billing.errors');
  const router = useRouter();
  const wide = useWide();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sandbox, setSandbox] = useState(state.sandbox ?? true);
  const client = () => api(location.origin).api.admin.billing.grow;
  async function run(call: () => Promise<Response>, done: (r: Response) => Promise<void> | void) {
    setBusy(true);
    try {
      const r = await call();
      if (!r.ok) return toast.error(errorText(errors, await errorCode(r)));
      await done(r);
      router.refresh();
    } catch {
      toast.error(errors('internal_error'));
    } finally {
      setBusy(false);
    }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget,
      data = new FormData(form);
    return run(
      () =>
        client().$put({
          json: { keys: { userId: String(data.get('id')), pageCode: String(data.get('secret')), sandbox } },
        }),
      () => {
        form.reset();
        toast.success(t('saved'));
      },
    );
  }
  function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(
      () => client().check.$post({ json: { fullName: String(data.get('name')), phone: String(data.get('phone')) } }),
      async (r) => {
        if ((await r.json()).connected) toast.success(t('verified'));
        else toast.error(t('failed'));
      },
    );
  }
  const badge = !state.connected ? (
    <Badge tone="neutral">{p('notConnected')}</Badge>
  ) : state.sandbox ? (
    <Badge tone="warning" dot>
      {t('sandboxBadge')}
    </Badge>
  ) : (
    <Badge tone="success" dot>
      {p('liveBadge')}
    </Badge>
  );
  return (
    <ChoiceCard
      mark={<ServiceMark service="grow" size="lg" decorative />}
      title="Grow"
      line={t('line')}
      state={badge}
      footer={
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger
            render={<Button variant={state.connected ? 'secondary' : 'primary'} art={state.connected ? undefined : art.payments} className="max-sm:w-full" />}
          >
            {state.connected ? <Settings2 aria-hidden /> : null}
            {state.connected ? t('manage') : t('connect')}
          </SheetTrigger>
          <SheetContent side={wide ? 'end' : 'bottom'} title="Grow" description={t('sheetText')}>
            <div className="flex flex-col gap-6">
              {!owner ? (
                <Alert tone="info" title={t('ownerOnly')} />
              ) : (
                <Form onSubmit={save} aria-label={t('title')} className="gap-4">
                  <Field>
                    <Label text={t('id')} />
                    <Input name="id" required dir="ltr" autoComplete="off" spellCheck={false} />
                  </Field>
                  <Field>
                    <Label text={t('secret')} />
                    <Input name="secret" required type="password" autoComplete="new-password" dir="ltr" />
                  </Field>
                  <Field className="flex-row items-center justify-between gap-4">
                    <span className="flex items-center gap-1">
                      <FieldLabel>{t('sandbox')}</FieldLabel>
                      <InfoTip about={t('sandbox')}>{t('sandboxInfo')}</InfoTip>
                    </span>
                    <Switch checked={sandbox} onCheckedChange={setSandbox} />
                  </Field>
                  <Button type="submit" variant="primary" size="lg" block disabled={busy}>
                    {state.connected ? t('update') : t('save')}
                  </Button>
                </Form>
              )}
              {state.connected && owner ? (
                <>
                  <Form onSubmit={verify} aria-label={t('verify')} className="gap-4 border-t border-line pt-5">
                    <span className="flex items-center gap-1">
                      <h3 className="text-sm font-medium text-fg">{t('verify')}</h3>
                      <InfoTip about={t('verify')}>{t('probe')}</InfoTip>
                    </span>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field>
                        <Label text={t('name')} />
                        <Input name="name" autoComplete="name" required />
                      </Field>
                      <Field>
                        <Label text={t('phone')} />
                        <Input name="phone" type="tel" dir="ltr" autoComplete="tel-national" pattern="05[0-9]{8}" required />
                      </Field>
                    </div>
                    <Button type="submit" variant="secondary" disabled={busy} className="self-start">
                      <PlugZap aria-hidden />
                      {t('verify')}
                    </Button>
                  </Form>
                  <div className="flex justify-end border-t border-line pt-5">
                    <Button
                      disabled={busy}
                      variant="danger"
                      onClick={() =>
                        run(
                          () => client().$put({ json: { keys: null } }),
                          () => {
                            setOpen(false);
                            toast.success(t('removed'));
                          },
                        )
                      }
                    >
                      <Unplug aria-hidden />
                      {t('disconnect')}
                    </Button>
                  </div>
                </>
              ) : null}
            </div>
          </SheetContent>
        </Sheet>
      }
    >
      <Offers items={[t('offer1'), t('offer2'), t('offer3')]} />
      {!state.connected ? <Needs title={p('needTitle')}>{t('sheetText')}</Needs> : null}
      {state.connected && state.sandbox ? (
        <Alert tone="info" title={t('sandboxTitle')}>
          {t('sandboxText')}
        </Alert>
      ) : null}
    </ChoiceCard>
  );
}
