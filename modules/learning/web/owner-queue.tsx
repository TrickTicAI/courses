'use client';
/** Submissions to review: saved views with counts, one row per submission, the review in a window. */
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { FileText, Link2 } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EmptyState,
  LinkButton,
  Ltr,
  Panel,
  Tab,
  Tabs,
  TabsList,
  art,
} from '@platform/ui';
import type { Submission } from './assignment';
import { Assessment } from './assessment';

export type QueueRow = Submission & { lesson: string; latest: boolean; at: string };
type View = 'waiting' | 'reviewed' | 'all';
export const stateTone = { pending: 'warning', passed: 'success', failed: 'danger', superseded: 'neutral' } as const;

export function OwnerQueue({ rows, view: initial, locale }: { rows: QueueRow[]; view?: string; locale: string }) {
  const t = useTranslations('learning');
  const waiting = rows.filter((r) => r.latest && r.state === 'pending');
  const reviewed = rows.filter((r) => r.state === 'passed' || r.state === 'failed');
  const [view, setView] = React.useState<View>(
    initial === 'reviewed' || initial === 'all' ? initial : waiting.length || !rows.length ? 'waiting' : 'all',
  );
  const [open, setOpen] = React.useState<QueueRow | null>(null);
  const shown = view === 'waiting' ? waiting : view === 'reviewed' ? reviewed : rows;
  const when = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const current = open ? rows.find((r) => r.id === open.id) ?? open : null;
  return (
    <Panel
      flush
      title={t('queue')}
      count={rows.length}
      toolbar={
        <Tabs value={view} onValueChange={(v) => setView(v as View)}>
          <TabsList aria-label={t('queueViews')}>
            <Tab value="waiting">{t('viewWaiting', { count: waiting.length })}</Tab>
            <Tab value="reviewed">{t('viewReviewed', { count: reviewed.length })}</Tab>
            <Tab value="all">{t('viewAll', { count: rows.length })}</Tab>
          </TabsList>
        </Tabs>
      }
    >
      {shown.length ? (
        <ul className="flex flex-col">
          {shown.map((r) => {
            const review = r.latest && r.state === 'pending';
            return (
              <li key={r.id} className="flex items-center gap-3 border-b border-line px-5 py-3.5 last:border-b-0">
                <Avatar name={r.name} decorative />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium text-fg">{r.name}</span>
                    <Badge tone={stateTone[r.state]} dot>
                      {t(r.state)}
                    </Badge>
                  </span>
                  <span className="text-sm text-fg-3">
                    {r.lesson} · <span className="whitespace-nowrap">{t('attempt', { n: r.attempt })}</span>
                    <span className="max-md:hidden"> · {when.format(new Date(r.at))}</span>
                  </span>
                  <span dir="auto" className="truncate text-sm text-fg-2">
                    {r.feedback && !review ? r.feedback : r.body || r.link || r.files[0]?.name}
                  </span>
                </div>
                <Button
                  variant={review ? 'secondary' : 'ghost'}
                  size="sm"
                  aria-label={`${t(review ? 'reviewLesson' : 'open')}: ${r.name}`}
                  onClick={() => setOpen(r)}
                >
                  {t(review ? 'reviewShort' : 'open')}
                </Button>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState
          art={art.quiz}
          title={t(view === 'waiting' ? 'emptyWaiting' : 'emptyQueue')}
          description={t(view === 'waiting' && rows.length ? 'emptyWaitingText' : 'emptyQueueText')}
        />
      )}
      <Dialog open={!!current} onOpenChange={(o) => !o && setOpen(null)}>
        {current ? (
          <DialogContent size="lg">
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                {current.name}
                <Badge tone={stateTone[current.state]} dot>
                  {t(current.state)}
                </Badge>
              </DialogTitle>
              <DialogDescription>
                {current.lesson} · {t('attempt', { n: current.attempt })} · {when.format(new Date(current.at))}
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              <div className="flex flex-col gap-3 rounded-lg bg-surface-2 p-4">
                {current.body ? <p dir="auto" className="text-start whitespace-pre-wrap break-words text-base text-fg">{current.body}</p> : null}
                {current.link || current.files.length ? (
                  <div className="flex flex-wrap gap-2">
                    {current.link ? (
                      <LinkButton href={current.link} target="_blank" rel="noopener noreferrer" variant="secondary" size="sm">
                        <Link2 aria-hidden />
                        {t('showOriginal')}
                      </LinkButton>
                    ) : null}
                    {current.files.map((f) => (
                      <LinkButton key={f.id} href={'/api/assignments/files/' + f.id} download variant="secondary" size="sm">
                        <FileText aria-hidden />
                        <Ltr>{f.name}</Ltr>
                      </LinkButton>
                    ))}
                  </div>
                ) : null}
              </div>
              {current.feedback ? (
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-medium text-fg">{t('feedback')}</span>
                  <p className="whitespace-pre-wrap break-words text-base text-fg-2">
                    {current.feedback}
                    {current.score !== null ? (
                      <span className="num ms-2 text-fg-3">· {t('scoreValue', { score: current.score })}</span>
                    ) : null}
                  </p>
                </div>
              ) : null}
              {current.latest && current.state === 'pending' ? (
                <Assessment entry={current} onDone={() => setOpen(null)} />
              ) : null}
            </DialogBody>
          </DialogContent>
        ) : null}
      </Dialog>
    </Panel>
  );
}
