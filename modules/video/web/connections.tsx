'use client';
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowRight, Check, Cloud, HardDrive, MonitorPlay, Upload } from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  ChoiceCard,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldLabel,
  Form,
  InfoTip,
  Input,
  Panel,
  ServiceMark,
  Skeleton,
  Textarea,
  formatBytes,
  toast,
} from '@platform/ui';
const fields = {
  local: [],
  s3: ['endpoint', 'bucket', 'region', 'accessKeyId', 'secretAccessKey'],
  bunny: ['library', 'hostname', 'apiKey', 'signingKey'],
  mux: ['tokenId', 'apiKey', 'keyId', 'signingKey'],
  cloudflare: ['account', 'hostname', 'apiKey'],
} as const;
type Name = keyof typeof fields;
type Service = Exclude<Name, 'local' | 's3'>;
const services: Service[] = ['bunny', 'mux', 'cloudflare'];
const secret = ['apiKey', 'secretAccessKey', 'signingKey', 'tokenId', 'accessKeyId'];
type Status = {
  bytes: number;
  backend: 's3' | 'local';
  s3: boolean;
  providers: Record<string, boolean>;
};

/** Where uploads are kept (the server's disk or an S3 bucket) and which video services are connected. */
export function Connections() {
  const t = useTranslations('video'),
    locale = useLocale();
  const [status, set] = useState<Status>();
  const [open, setOpen] = useState<Name | null>(null);
  const [busy, setBusy] = useState<Name | null>(null);
  const load = useCallback(async () => {
    const r = await fetch('/api/admin/video/connections');
    if (!r.ok) throw Error();
    set(await r.json());
  }, []);
  useEffect(() => {
    void load().catch(() => toast.error(t('settingsFailed')));
  }, [load, t]);
  const label = (n: Name) => t(n === 'local' ? 'disk' : n);
  const configured = (n: Name) => n === 'local' || (n === 's3' ? Boolean(status?.s3) : Boolean(status?.providers[n]));
  /** Saves (or only verifies) a connection; with no values the stored keys are used. */
  async function send(name: Name, save: boolean, values: Record<string, string> | null) {
    setBusy(name);
    try {
      const payload = values && Object.keys(values).length ? (name === 's3' ? values : { provider: name, ...values }) : null;
      const r = await fetch('/api/admin/video/connections/' + name + '?save=' + save, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!r.ok) {
        const code = (await r.json()).error?.code;
        return code === 'move_to_local_first' ? 'moveFirst' : 'settingsFailed';
      }
      await load();
      toast.success(t(save ? 'saved' : 'verified'));
      return null;
    } catch {
      return 'settingsFailed';
    } finally {
      setBusy(null);
    }
  }
  async function quick(name: Name, save: boolean) {
    const problem = await send(name, save, null);
    if (problem) toast.error(t(problem));
  }
  // Isolated so a size keeps its order inside Hebrew text ("312 KB", never "KB 312").
  const size = status ? '\u2066' + formatBytes(status.bytes, locale) + '\u2069' : '';
  const connected = status ? services.filter((n) => configured(n)) : [];
  // A badge only says something worth knowing: in use, connected or ready to switch to.
  const stateOf = (name: Name) =>
    !status ? null : status.backend === name ? (
      <Badge tone="success" dot>
        {t('inUse')}
      </Badge>
    ) : name !== 'local' && configured(name) ? (
      <Badge tone={name === 's3' ? 'neutral' : 'success'} dot={name !== 's3'}>
        {t(name === 's3' ? 'configured' : 'connected')}
      </Badge>
    ) : null;
  const storageCard = (name: 'local' | 's3') => {
    const active = status?.backend === name;
    return (
      <ChoiceCard
        key={name}
        mark={<Mark name={name} />}
        title={label(name)}
        line={t(name === 'local' ? 'diskLine' : 's3Line')}
        selected={active}
        state={stateOf(name)}
        footer={
          !status || (name === 'local' && active) ? null : (
            <Actions>
              {active ? null : configured(name) ? (
                <Button variant="secondary" disabled={busy !== null} onClick={() => void quick(name, true)}>
                  {t('useStorage')}
                </Button>
              ) : null}
              {name === 's3' ? (
                <Button variant={configured('s3') ? 'ghost' : 'secondary'} onClick={() => setOpen('s3')}>
                  {t(configured('s3') ? 'change' : 'setUp')}
                </Button>
              ) : null}
            </Actions>
          )
        }
      />
    );
  };
  return (
    <>
      <Group title={t('storage')} info={t('storageInfo')}>
        <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          {status ? (
            <>
              <Panel className="gap-5 ring-2 ring-brand">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-surface-2 text-fg-2 sm:size-16 [&_svg]:size-7">
                    {status.backend === 's3' ? <Cloud /> : <HardDrive />}
                  </span>
                  <div className="flex min-w-0 flex-col gap-1">
                    {status ? (
                      <>
                        <span className="flex flex-wrap items-center gap-2">
                          <h3 className="text-card-title font-semibold text-fg">{t(status.backend === 's3' ? 'summary.inS3' : 'summary.onDisk')}</h3>
                          {stateOf(status.backend === 's3' ? 's3' : 'local')}
                        </span>
                        <p className="text-base text-fg-2">
                          {t('summary.stored', { size })}{' '}
                          {connected.length ? t('summary.through', { services: connected.map(label).join(t('summary.and')) }) : t('summary.fromServer')}
                        </p>
                      </>
                    ) : (
                      <>
                        <Skeleton className="h-6 w-64" />
                        <Skeleton className="h-5 w-80" />
                      </>
                    )}
                  </div>
                </div>
                {status ? (
                  // The way a file travels: uploaded, kept, then played.
                  <ol aria-label={t('summary.path')} className="flex items-start gap-1 border-t border-line pt-5 max-sm:justify-between">
                    <FlowStep mark={<Tile><Upload /></Tile>} label={t('summary.upload')} />
                    <FlowArrow />
                    <FlowStep mark={<ServiceMark service={status.backend === 's3' ? 's3' : 'local'} size="md" decorative />} label={label(status.backend === 's3' ? 's3' : 'local')} />
                    <FlowArrow />
                    <FlowStep
                      mark={connected[0] ? <ServiceMark service={connected[0]} size="md" decorative /> : <Tile><MonitorPlay /></Tile>}
                      label={connected[0] ? label(connected[0]) : t('summary.self')}
                    />
                  </ol>
                ) : null}
                {status?.backend === 's3' ? (
                  <Button variant="ghost" className="self-start" onClick={() => setOpen('s3')}>
                    {t('change')}
                  </Button>
                ) : null}
              </Panel>
              {storageCard(status.backend === 's3' ? 'local' : 's3')}
            </>
          ) : (
            <Loading count={2} />
          )}
        </div>
      </Group>
      <Group title={t('videoServices')} info={t('cost')}>
        {/* By the group's own width: beside the owner's menu a laptop has room for two, not three. */}
        <div className="@container">
          <div className="grid gap-4 @xl:grid-cols-2 @4xl:grid-cols-3">
            {status
              ? services.map((name) => (
                  <ChoiceCard
                    key={name}
                    mark={<Mark name={name} />}
                    title={label(name)}
                    line={t(name + 'Line')}
                    state={stateOf(name)}
                    footer={
                      configured(name) ? (
                        <Actions>
                          <Button variant="secondary" disabled={busy !== null} onClick={() => void quick(name, false)}>
                            {t('verify')}
                          </Button>
                          <Button variant="ghost" onClick={() => setOpen(name)}>
                            {t('change')}
                          </Button>
                        </Actions>
                      ) : (
                        <Actions>
                          <Button variant="secondary" onClick={() => setOpen(name)}>
                            {t('connect')}
                          </Button>
                        </Actions>
                      )
                    }
                  >
                    <ul className="flex flex-col gap-1.5 ps-14 text-sm text-fg-2 max-sm:hidden">
                      {(['a', 'b'] as const).map((point) => (
                        <li key={point} className="flex items-start gap-2">
                          <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                          {t(`points.${name}.${point}`)}
                        </li>
                      ))}
                    </ul>
                  </ChoiceCard>
                ))
              : <Loading count={3} />}
          </div>
        </div>
      </Group>
      <ConnectionDialog
        name={open}
        busy={busy !== null}
        title={open ? (open === 's3' ? t('s3Title') : t('connectTitle', { name: label(open) })) : ''}
        onClose={() => setOpen(null)}
        onSave={async (values) => {
          if (!open) return null;
          const problem = await send(open, true, values);
          if (!problem) setOpen(null);
          return problem;
        }}
      />
    </>
  );
}

/** One stop on a file's way, its mark over its name. */
function FlowStep({ mark, label }: { mark: React.ReactNode; label: string }) {
  return (
    <li className="flex w-24 flex-col items-center gap-2 text-center">
      {mark}
      <span className="text-sm leading-tight text-fg-2">{label}</span>
    </li>
  );
}

function FlowArrow() {
  return (
    <li aria-hidden className="flex h-9 items-center text-fg-3">
      <ArrowRight className="icon-dir size-4" />
    </li>
  );
}

/** A card's buttons, lined up with its name and line rather than under its mark. */
// On a phone the card's buttons take its full width (a lone one is never stuck to one side).
function Actions({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 ps-14 max-sm:w-full max-sm:ps-0 max-sm:*:flex-1">{children}</div>;
}

/** A neutral tile the size of a service mark, for the steps no service owns. */
function Tile({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-md bg-surface-2 text-fg-2 ring-1 ring-line ring-inset [&_svg]:size-5">{children}</span>;
}

/** The service's own mark (the server's disk for local storage). */
function Mark({ name }: { name: Name }) {
  return <ServiceMark service={name} size="lg" decorative />;
}

function Group({ title, info, children }: { title: string; info: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex items-center gap-1">
        <h2 id={id} className="text-md font-semibold text-fg">
          {title}
        </h2>
        <InfoTip about={title}>{info}</InfoTip>
      </div>
      {children}
    </section>
  );
}

function Loading({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => <Skeleton key={i} className="h-40 rounded-lg" />);
}

/** The keys for one storage or video service; saving verifies them first. */
function ConnectionDialog({
  name,
  title,
  busy,
  onClose,
  onSave,
}: {
  name: Name | null;
  title: string;
  busy: boolean;
  onClose: () => void;
  onSave: (values: Record<string, string>) => Promise<string | null>;
}) {
  const t = useTranslations('video');
  const [values, edit] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    edit({});
    setProblem(null);
  }, [name]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem(await onSave(values));
  }
  return (
    <Dialog open={name !== null} onOpenChange={(on) => (on ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {name && name !== 'local' ? <DialogDescription>{t('help.' + name)}</DialogDescription> : null}
        </DialogHeader>
        {name ? (
          <Form onSubmit={submit} className="gap-4">
            {fields[name].map((k) => (
              <Field key={name + k}>
                <FieldLabel>{t('fields.' + k)}</FieldLabel>
                {k === 'signingKey' && name === 'mux' ? (
                  <Textarea dir="ltr" required autoComplete="off" className="text-start" value={values[k] ?? ''} onChange={(e) => edit({ ...values, [k]: e.target.value })} />
                ) : (
                  <Input
                    dir="ltr"
                    required
                    autoComplete="off"
                    className="text-start"
                    type={secret.includes(k) ? 'password' : 'text'}
                    value={values[k] ?? ''}
                    onChange={(e) => edit({ ...values, [k]: e.target.value })}
                  />
                )}
              </Field>
            ))}
            {problem ? <Alert tone="warning" title={t(problem)} /> : null}
            <DialogFooter>
              <Button variant="primary" type="submit" disabled={busy}>
                {t(name === 's3' ? 'useStorage' : 'save')}
              </Button>
            </DialogFooter>
          </Form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
