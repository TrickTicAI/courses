'use client';
import { useState, useEffect } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { History, RefreshCw, Webhook } from 'lucide-react';
import {
  Badge,
  Button,
  Checkbox,
  DataTable,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DropdownMenuItem,
  EmptyState,
  Field,
  FieldInline,
  FieldLabel,
  Fieldset,
  FieldsetLegend,
  Form,
  Input,
  MiddleTruncate,
  Panel,
  Skeleton,
} from '@platform/ui';
import { client, data, useAction, RowMenu, Secret } from './common';
const list = () => data(client().webhooks.$get());
type Overview = Awaited<ReturnType<typeof list>>;
type EventName = Overview['endpoints'][number]['events'][number];
type Delivery = Overview['deliveries'][number];
const names: EventName[] = [
  'order.paid',
  'order.refunded',
  'enrolment.granted',
  'enrolment.removed',
  'course.completed',
  'user.registered',
];
const tones: Record<string, 'success' | 'danger' | 'warning' | 'neutral'> = {
  sent: 'success',
  failed: 'danger',
  pending: 'warning',
  disabled: 'neutral',
};

/** Outgoing webhooks: the receivers, then the latest deliveries with their answers. */
export function WebhookPanel({ creating, onCreating }: { creating: boolean; onCreating: (on: boolean) => void }) {
  const t = useTranslations('access-tokens'),
    locale = useLocale(),
    { run, busy, feedback } = useAction(),
    [rows, setRows] = useState<Overview | null>(null);
  const [address, setAddress] = useState(''),
    [events, setEvents] = useState<EventName[]>([]),
    [secret, setSecret] = useState('');
  const refresh = async () => setRows(await list());
  const label = (name: EventName) => t('event.' + name.split('.')[1]);
  const receiver = (id: string) => rows?.endpoints.find((s) => s.id === id);
  useEffect(() => {
    void run(refresh);
  }, []);
  useEffect(() => {
    if (!creating) return;
    setAddress('');
    setEvents([]);
  }, [creating]);
  const time = (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const attempt = (d: Delivery) => {
    const last = d.attempts.at(-1);
    if (!last) return t('emptyAttempts');
    return last.httpStatus ? t('attempt', { code: last.httpStatus }) : t('unreachable');
  };
  const loading = (
    <div className="flex flex-col gap-2 p-5">
      <Skeleton className="h-10" />
      <Skeleton className="h-10" />
    </div>
  );
  return (
    <div className="flex flex-col gap-5">
      {feedback}
      <Panel flush icon={<Webhook />} title={t('receivers')} count={rows ? rows.endpoints.length : undefined} info={t('hooksInfo')}>
        {!rows ? (
          loading
        ) : rows.endpoints.length === 0 ? (
          <EmptyState
            icon={<Webhook />}
            title={t('emptyHooks')}
            description={t('emptyHooksText')}
            action={
              <Button variant="secondary" onClick={() => onCreating(true)}>
                {t('addHook')}
              </Button>
            }
          />
        ) : (
          <DataTable
            caption={t('receivers')}
            rows={rows.endpoints}
            rowKey={(s) => s.id}
            columns={[
              {
                key: 'url',
                header: t('address'),
                primary: true,
                cell: (s) => (
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <MiddleTruncate value={s.url} />
                    <span className="truncate text-sm font-normal text-fg-3">{s.events.map(label).join(' · ')}</span>
                  </span>
                ),
              },
              {
                key: 'events',
                header: t('events'),
                align: 'center',
                cell: (s) => <span className="num">{s.events.length}</span>,
              },
              {
                key: 'state',
                header: t('state'),
                align: 'center',
                cell: (s) => (
                  <Badge tone={s.enabled ? 'success' : 'neutral'} dot>
                    {s.enabled ? t('active') : t('disabled')}
                  </Badge>
                ),
              },
              {
                key: 'actions',
                header: <span className="sr-only">{t('actions')}</span>,
                actions: true,
                cell: (s) => (
                  <RowMenu label={t('actionsFor', { name: s.url })}>
                    <DropdownMenuItem
                      variant={s.enabled ? 'danger' : 'default'}
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await data(client().webhooks[':id'].$patch({ param: { id: s.id }, json: { enabled: !s.enabled } }));
                          await refresh();
                        })
                      }
                    >
                      {t(s.enabled ? 'disable' : 'enable')}
                    </DropdownMenuItem>
                  </RowMenu>
                ),
              },
            ]}
          />
        )}
      </Panel>
      <Panel
        flush
        icon={<History />}
        title={t('deliveries')}
        count={rows?.deliveries.length || undefined}
        action={
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => run(refresh)}>
            <RefreshCw aria-hidden />
            {t('refresh')}
          </Button>
        }
      >
        {!rows ? (
          loading
        ) : !rows.deliveries.length ? (
          <EmptyState size="sm" icon={<History />} title={t('noDeliveries')} description={t('noDeliveriesText')} />
        ) : (
          <DataTable
            caption={t('deliveries')}
            rows={rows.deliveries}
            rowKey={(d) => d.id}
            columns={[
              {
                key: 'event',
                header: t('event.title'),
                primary: true,
                cell: (d) => (
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span>{label(d.event)}</span>
                    {receiver(d.endpointId) ? <MiddleTruncate value={receiver(d.endpointId)!.url} className="text-sm font-normal text-fg-3" /> : null}
                  </span>
                ),
              },
              { key: 'at', header: t('when'), align: 'center', cell: (d) => <span className="num whitespace-nowrap">{time(d.at)}</span> },
              {
                key: 'status',
                header: t('state'),
                align: 'center',
                cell: (d) => (
                  <Badge tone={tones[d.status] ?? 'neutral'} dot>
                    {t('status.' + d.status)}
                  </Badge>
                ),
              },
              {
                key: 'answer',
                header: t('answer'),
                align: 'center',
                cell: (d) => <span className="num whitespace-nowrap">{attempt(d)}</span>,
              },
              {
                key: 'actions',
                header: <span className="sr-only">{t('actions')}</span>,
                actions: true,
                cell: (d) => (
                  <RowMenu label={t('actionsFor', { name: label(d.event) })}>
                    <DropdownMenuItem
                      disabled={busy || !receiver(d.endpointId)?.enabled}
                      onClick={() =>
                        run(async () => {
                          await data(client().webhooks.deliveries[':id'].resend.$post({ param: { id: d.id } }));
                          await refresh();
                        })
                      }
                    >
                      {t('resend')}
                    </DropdownMenuItem>
                  </RowMenu>
                ),
              },
            ]}
          />
        )}
      </Panel>
      <Dialog open={creating} onOpenChange={onCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('addHook')}</DialogTitle>
            <DialogDescription>{t('addHookText')}</DialogDescription>
          </DialogHeader>
          <Form
            className="gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                const v = await data(client().webhooks.$post({ json: { url: address, events } }));
                onCreating(false);
                setSecret(v.secret);
                await refresh();
              });
            }}
          >
            <Field>
              <FieldLabel>{t('address')}</FieldLabel>
              <Input type="url" dir="ltr" required className="text-start" placeholder="https://" value={address} onChange={(e) => setAddress(e.target.value)} />
            </Field>
            <Fieldset className="gap-2.5">
              <FieldsetLegend className="text-sm font-medium">{t('events')}</FieldsetLegend>
              <div className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
                {names.map((n) => (
                  <FieldInline key={n} className="items-center">
                    <Checkbox checked={events.includes(n)} onCheckedChange={(on) => setEvents(on ? [...events, n] : events.filter((v) => v !== n))} />
                    <FieldLabel>{label(n)}</FieldLabel>
                  </FieldInline>
                ))}
              </div>
            </Fieldset>
            {feedback}
            <DialogFooter>
              <Button variant="primary" type="submit" disabled={busy || !events.length}>
                {t('addHook')}
              </Button>
            </DialogFooter>
          </Form>
        </DialogContent>
      </Dialog>
      {secret && <Secret value={secret} close={() => setSecret('')} />}
    </div>
  );
}
