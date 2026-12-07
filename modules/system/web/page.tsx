import { getTranslations } from 'next-intl/server';
import { ChevronDown, CircleAlert, CircleCheck, CircleDashed, CircleX, Download, HardDrive, ListRestart } from 'lucide-react';
import {
  Alert,
  LinkButton,
  Ltr,
  PageBar,
  PageBody,
  Panel,
  Progress,
  art,
  cn,
} from '@platform/ui';
import { localeOf } from '../../../platform/i18n';
import { AdminFrame } from '../../../platform/frame/admin';
import { pageMetadata, viewer, type PageProps } from '../../../platform/frame';
import { readHealth } from '../server/health';
import { SystemAction, UpdateSwitch } from './actions';

export const generateMetadata = pageMetadata('system');

/** How each reading feels: fine, waiting for something, needs a look, or failing. */
type Tone = 'success' | 'neutral' | 'warning' | 'danger';
const tone = (status: string): Tone =>
  status === 'ok' ? 'success' : ['unconfigured', 'waiting'].includes(status) ? 'neutral' : status === 'unknown' || status === 'pending' || status === 'overdue' || status === 'full' ? 'warning' : 'danger';
const icons = { success: CircleCheck, neutral: CircleDashed, warning: CircleAlert, danger: CircleX } as const;

export default async function SystemPage({ params }: PageProps) {
  const locale = localeOf((await params).locale);
  const person = await viewer();
  if (person?.role !== 'owner' && person?.role !== 'admin')
    return (
      <AdminFrame locale={locale} path="/admin/system">
        {null}
      </AdminFrame>
    );
  const [h, t] = await Promise.all([readHealth(), getTranslations({ locale, namespace: 'system' })]);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const date = (n: number) =>
    new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(n) + ' UTC';
  const events = [
    { label: t('httpError'), at: h.httpError },
    { label: t('mailError'), at: h.mailError },
    { label: t('backupFailure'), at: h.backupFailedAt },
  ]
    .filter((e) => e.at && Date.now() - e.at < 7 * 86400_000)
    .sort((a, b) => Number(b.at) - Number(a.at));
  // Isolated so the size keeps its order inside Hebrew text ("160.6 GiB", never "GiB 160.6").
  const gib = (bytes: number) => '\u2066' + number.format(bytes / 2 ** 30) + ' GiB\u2069';
  // Free space is what the school can still write, so the check and the meter say the same thing.
  const free = h.freeBytes !== null && h.capacityBytes ? h.freeBytes : null;
  const checks = Object.entries(h.statuses).map(([key, value]) => ({
    key,
    tone: tone(value),
    text:
      value === 'unknown'
        ? t('unknown')
        : key === 'storage' && free !== null
          ? t('storageStatus.' + value, { free: gib(free) })
          : t('status.' + key + '.' + value),
  }));
  // Whatever needs a look comes first.
  const order = { danger: 0, warning: 1, neutral: 2, success: 3 } as const;
  checks.sort((a, b) => order[a.tone] - order[b.tone]);
  const attention = checks.filter((c) => c.tone === 'warning' || c.tone === 'danger');
  const calm = checks.filter((c) => c.tone !== 'warning' && c.tone !== 'danger');
  const problems = h.failedJobs.length + events.length;
  const used = free !== null && h.capacityBytes ? Math.round(((h.capacityBytes - free) / h.capacityBytes) * 100) : null;
  const full = h.statuses.storage === 'full';
  const check = (c: (typeof checks)[number]) => {
    const Icon = icons[c.tone];
    return (
      <li
        key={c.key}
        className={cn(
          'flex items-start gap-3 rounded-md p-3.5',
          c.tone === 'warning' ? 'bg-warning-soft' : c.tone === 'danger' ? 'bg-danger-soft' : 'bg-surface-2',
        )}
      >
        <Icon
          aria-hidden
          className={cn(
            'mt-0.5 size-5 shrink-0',
            c.tone === 'success' && 'text-success',
            c.tone === 'neutral' && 'text-fg-3',
            c.tone === 'warning' && 'text-warning',
            c.tone === 'danger' && 'text-danger',
          )}
        />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-base font-medium text-fg">{t('labels.' + c.key)}</span>
          <span className="text-sm text-fg-2">{c.text}</span>
        </span>
      </li>
    );
  };
  return (
    <AdminFrame locale={locale} path="/admin/system">
      <PageBar
        title={t('title')}
        info={t('description')}
        actions={
          <LinkButton href="/api/admin/system/support" variant="secondary">
            <Download aria-hidden />
            {t('bundle')}
          </LinkButton>
        }
      />
      <PageBody>
        <Panel
          art={h.degraded ? undefined : art.shield}
          icon={h.degraded ? <CircleAlert className="text-warning" /> : undefined}
          title={h.degraded ? t('attention', { count: attention.length }) : t('allGood')}
        >
          <p className="-mt-3 text-sm text-fg-2">
            {t('versionLine')} <Ltr className="num font-medium text-fg">{h.version}</Ltr>
            {h.backupAt ? (
              <>
                {' · '}
                {t('backupTime')} <span className="num">{date(h.backupAt)}</span>
              </>
            ) : null}
          </p>
          <ul className="grid gap-3 max-sm:hidden sm:grid-cols-2 xl:grid-cols-3">{checks.map(check)}</ul>
          {/* On a phone what needs a look stays in view; the calm checks fold under one line. */}
          <div className="flex flex-col gap-3 sm:hidden">
            {attention.length ? <ul className="flex flex-col gap-3">{attention.map(check)}</ul> : null}
            {calm.length ? (
              <details className="group flex flex-col">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md text-sm font-medium text-fg-2 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  <ChevronDown aria-hidden className="size-4 shrink-0 transition-transform group-open:rotate-180" />
                  {t('otherChecks', { count: calm.length })}
                </summary>
                <ul className="flex flex-col gap-3 pt-1">{calm.map(check)}</ul>
              </details>
            ) : null}
          </div>
        </Panel>
        <div className="grid items-stretch gap-5 lg:grid-cols-3">
          <Panel icon={<HardDrive />} title={t('disk')}>
            {used !== null && free !== null && h.capacityBytes ? (
              <div className="flex flex-1 flex-col justify-center gap-3">
                <p className="flex items-baseline gap-2">
                  <span className={cn('num text-metric leading-none font-semibold tracking-tight', full ? 'text-warning' : 'text-fg')}>
                    {t('percent', { value: used })}
                  </span>
                  <span className="text-sm text-fg-2">{t('usedWord')}</span>
                </p>
                <Progress value={used} tone={full ? 'warning' : 'brand'} aria-label={t('disk')} />
                <p className="text-sm text-fg-2">{t('freeOf', { free: gib(free), total: gib(h.capacityBytes) })}</p>
              </div>
            ) : (
              <p className="text-sm text-fg-2">{t('unknownShort')}</p>
            )}
          </Panel>
          <Panel flush icon={<ListRestart />} title={t('jobs')} count={problems || undefined}>
            <p className="px-5 pt-3.5 pb-3 text-sm text-fg-2">
              {h.depth === null
                ? t('unknownShort')
                : t.rich('waiting', { count: h.depth, n: (chunks) => <span className="num font-semibold text-fg">{chunks}</span> })}
            </p>
            {problems ? (
              <div className="flex flex-col divide-y divide-line border-t border-line">
                {h.failedJobs.length ? (
                  <section aria-label={t('failedJobs')} className="flex flex-col">
                    <h3 className="px-5 pt-3 pb-1 text-xs font-semibold text-fg-3">{t('failedJobs')}</h3>
                    <ul className="flex flex-col divide-y divide-line">
                      {h.failedJobs.map((j) => (
                        <li key={j.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3">
                          <span className="flex min-w-0 flex-1 flex-col">
                            <Ltr className="text-start font-mono text-sm break-all text-fg">{j.name}</Ltr>
                            <span className="num text-sm text-fg-3">{date(j.at.getTime())}</span>
                          </span>
                          <SystemAction action={{ id: j.id, name: j.name }} />
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
                {events.length ? (
                  <section aria-label={t('errors')} className="flex flex-col">
                    <h3 className="px-5 pt-3 pb-1 text-xs font-semibold text-fg-3">{t('errors')}</h3>
                    <ul className="flex flex-col divide-y divide-line">
                      {events.map((e) => (
                        <li key={e.label} className="flex items-start gap-3 px-5 py-3">
                          <CircleX aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
                          <span className="flex min-w-0 flex-col">
                            <span className="text-base text-fg">{e.label}</span>
                            <span className="num text-sm text-fg-3">{date(Number(e.at))}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-1 items-center gap-3 border-t border-line px-5 py-4">
                <CircleCheck aria-hidden className="size-5 shrink-0 text-success" />
                <span className="flex min-w-0 flex-col">
                  <span className="text-base font-medium text-fg">{t('noProblems')}</span>
                  <span className="text-sm text-fg-2">{t('noProblemsText')}</span>
                </span>
              </div>
            )}
          </Panel>
          <Panel art={art.gear} title={t('updates')} info={t('privacy')}>
            <UpdateSwitch enabled={h.checkUpdates} />
            {h.update ? (
              <Alert tone="info" title={t('available', { version: h.update })}>
                <Ltr className="mt-1 block font-mono text-sm">./courses update --version {h.update}</Ltr>
              </Alert>
            ) : (
              <p className="flex items-center gap-2 text-sm text-fg-2">
                <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
                {t('upToDate', { version: '\u2066' + h.version + '\u2069' })}
              </p>
            )}
            {h.releaseUnavailable ? <Alert tone="warning" title={t('unavailable')} /> : null}
          </Panel>
        </div>
      </PageBody>
    </AdminFrame>
  );
}
