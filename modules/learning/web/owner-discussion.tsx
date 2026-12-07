'use client';
/** A lesson's discussion as the teaching team sees it: the composer, then each thread with its replies and a ⋯ menu. */
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { EyeOff, Eye, Flag, MessagesSquare, MoreHorizontal, Pencil, Reply, Trash2 } from 'lucide-react';
import {
  Avatar,
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Field,
  FieldLabel,
  Panel,
  Textarea,
} from '@platform/ui';
import type { Comment } from './discussion';
import { DialogForm, useSend } from './owner-kit';
import { str } from './form';

export function OwnerDiscussion({ lessonId, rows }: { lessonId: string; rows: Comment[] }) {
  const t = useTranslations('learning');
  const send = useSend();
  const [body, setBody] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [writing, setWriting] = React.useState<{ kind: 'reply' | 'edit'; row: Comment } | null>(null);
  const roots = rows.filter((r) => !r.parentId);
  async function post(event: React.FormEvent) {
    event.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    if (await send('discussions/post', { lessonId, parentId: null, body: body.trim() }, t('posted'))) setBody('');
    setBusy(false);
  }
  function show(row: Comment, reply = false) {
    const base = { id: row.id, lessonId };
    const act = (action: string) => () => void send('discussions/comment', { ...base, action });
    return (
      <div className="flex items-start gap-3">
        <Avatar name={row.name ?? '?'} size={reply ? 'sm' : 'md'} decorative />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            {row.name ? <span className="font-medium text-fg">{row.name}</span> : null}
            {row.name && row.instructor ? <Badge tone="brand">{t('instructor')}</Badge> : null}
            {row.reported ? <Badge tone="warning">{t('reported')}</Badge> : null}
            {row.hidden && row.moderator ? <Badge>{t('hidden')}</Badge> : null}
          </div>
          <p dir="auto" className="whitespace-pre-wrap break-words text-start text-base text-fg-2">{row.body ?? t('removed')}</p>
        </div>
        {row.body ? (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="plain" size="icon-sm" aria-label={`${t('commentActions')}: ${row.name ?? ''}`} />}>
              <MoreHorizontal aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {!row.parentId && !row.hidden ? (
                <DropdownMenuItem onClick={() => setWriting({ kind: 'reply', row })}>
                  <Reply aria-hidden className="icon-dir" />
                  {t('reply')}
                </DropdownMenuItem>
              ) : null}
              {row.mine ? (
                <DropdownMenuItem onClick={() => setWriting({ kind: 'edit', row })}>
                  <Pencil aria-hidden />
                  {t('edit')}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onClick={act('report')}>
                  <Flag aria-hidden />
                  {t('report')}
                </DropdownMenuItem>
              )}
              {row.moderator ? (
                <DropdownMenuItem onClick={act(row.hidden ? 'restore' : 'hide')}>
                  {row.hidden ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
                  {t(row.hidden ? 'restore' : 'hide')}
                </DropdownMenuItem>
              ) : null}
              {row.mine ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="danger" onClick={act('delete')}>
                    <Trash2 aria-hidden />
                    {t('remove')}
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    );
  }
  return (
    <Panel title={t('discussion')} icon={<MessagesSquare aria-hidden />} count={roots.length}>
      <form onSubmit={post} className="flex flex-col gap-3">
        <Field>
          {/* With no comments yet, the composer itself invites the first one: no empty picture under it. */}
          <FieldLabel>{t(roots.length ? 'newComment' : 'emptyDiscussion')}</FieldLabel>
          <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={roots.length ? 3 : 2} required maxLength={8000} />
        </Field>
        <Button type="submit" variant="secondary" className="self-end" disabled={busy || !body.trim()}>
          {t('post')}
        </Button>
      </form>
      {roots.length ? (
        <ul className="-mx-5 -mb-5 flex flex-col border-t border-line">
          {roots.map((root) => (
            <li key={root.id} className="flex flex-col gap-3 border-b border-line px-5 py-4 last:border-b-0">
              {show(root)}
              {rows
                .filter((r) => r.parentId === root.id)
                .map((r) => (
                  <div key={r.id} className="ms-12 border-s border-line ps-4">
                    {show(r, true)}
                  </div>
                ))}
            </li>
          ))}
        </ul>
      ) : null}
      {writing ? (
        <DialogForm
          open
          onOpenChange={(o) => !o && setWriting(null)}
          title={t(writing.kind === 'reply' ? 'newReply' : 'edit')}
          description={writing.row.body ?? undefined}
          submit={t(writing.kind === 'reply' ? 'reply' : 'save')}
          path={writing.kind === 'reply' ? 'discussions/post' : 'discussions/comment'}
          done={writing.kind === 'reply' ? t('posted') : undefined}
          payload={(f) =>
            writing.kind === 'reply'
              ? { lessonId, parentId: writing.row.id, body: str(f, 'body') }
              : { id: writing.row.id, lessonId, action: 'edit', body: str(f, 'body') }
          }
        >
          <Field>
            <FieldLabel>{t(writing.kind === 'reply' ? 'newReply' : 'comment')}</FieldLabel>
            <Textarea
              name="body"
              rows={4}
              required
              maxLength={8000}
              defaultValue={writing.kind === 'edit' ? writing.row.body ?? '' : undefined}
            />
          </Field>
        </DialogForm>
      ) : null}
    </Panel>
  );
}
