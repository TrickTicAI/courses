'use client';
import { useEffect, useState } from 'react';
import { useTranslations, useLocale } from 'next-intl';
import { KeyRound } from 'lucide-react';
import {
  Badge,
  Button,
  Checkbox,
  DataTable,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenuItem,
  EmptyState,
  Field,
  FieldInline,
  FieldLabel,
  Fieldset,
  FieldsetLegend,
  Form,
  Input,
  Panel,
  Skeleton,
  art,
} from '@platform/ui';
import { permissions, type Permission } from '../permissions';
import { client, data, RowMenu, Secret, useAction } from './common';
const list = () => data(client()['access-tokens'].$get());
type Token = Awaited<ReturnType<typeof list>>[number];

/** The keys agents and scripts use for the school's API: one row each, created in a dialog. */
export function TokenPanel({
  initial,
  owner,
  creating,
  onCreating,
}: {
  /** The list as the page was served, or null to fetch it here. */
  initial: Token[] | null;
  owner: boolean;
  creating: boolean;
  onCreating: (on: boolean) => void;
}) {
  const t = useTranslations('access-tokens'),
    locale = useLocale(),
    { run, busy, feedback } = useAction();
  const [rows, setRows] = useState<Token[] | null>(initial),
    [secret, setSecret] = useState('');
  const [name, setName] = useState(''),
    [expiry, setExpiry] = useState(''),
    [scopes, setScopes] = useState<Permission[]>(['read']);
  const refresh = async () => setRows(await list());
  useEffect(() => {
    if (!initial) void run(refresh);
  }, []);
  useEffect(() => {
    if (!creating) return;
    setName('');
    setExpiry('');
    setScopes(['read']);
  }, [creating]);
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale, { dateStyle: 'medium' });
  const state = (row: Token) =>
    row.revokedAt ? 'revoked' : row.expiresAt && new Date(row.expiresAt).getTime() < Date.now() ? 'expired' : 'active';
  const active = rows?.filter((row) => state(row) === 'active').length ?? 0;
  return (
    <>
      <Panel flush icon={<KeyRound />} title={t('yourTokens')} count={rows ? active : undefined} info={t('tokensInfo')}>
        {feedback ? <div className="p-5">{feedback}</div> : null}
        {rows === null ? (
          <div className="flex flex-col gap-2 p-5">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            art={art.sprout}
            title={t('none')}
            description={t('noneText')}
            action={
              <Button variant="secondary" onClick={() => onCreating(true)}>
                {t('create')}
              </Button>
            }
          />
        ) : (
          <DataTable
            caption={t('yourTokens')}
            rows={rows}
            rowKey={(row) => row.id}
            columns={[
              {
                key: 'name',
                header: t('name'),
                primary: true,
                cell: (row) => (
                  <span className="flex min-w-0 items-center gap-3">
                    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-2 text-fg-2 [&_svg]:size-4 @max-[40rem]:hidden">
                      <KeyRound />
                    </span>
                    <span dir="auto" className="min-w-0 truncate">{row.name}</span>
                  </span>
                ),
              },
              {
                key: 'scopes',
                header: t('scopes'),
                cell: (row) => (
                  <span className="flex flex-wrap gap-1">
                    {row.permissions.map((p) => (
                      <Badge key={p} tone="outline">
                        {t('scopeShort.' + p)}
                      </Badge>
                    ))}
                  </span>
                ),
              },
              {
                key: 'used',
                header: t('last'),
                align: 'center',
                cell: (row) => (row.lastUsedAt ? <span className="num whitespace-nowrap">{date(row.lastUsedAt)}</span> : t('never')),
              },
              {
                key: 'expires',
                header: t('expiry'),
                align: 'center',
                cell: (row) => (row.expiresAt ? <span className="num whitespace-nowrap">{date(row.expiresAt)}</span> : t('noExpiry')),
              },
              {
                key: 'state',
                header: t('state'),
                align: 'center',
                cell: (row) => {
                  const s = state(row);
                  return (
                    <Badge tone={s === 'active' ? 'success' : s === 'expired' ? 'warning' : 'neutral'} dot>
                      {t(s)}
                    </Badge>
                  );
                },
              },
              {
                key: 'actions',
                header: <span className="sr-only">{t('actions')}</span>,
                actions: true,
                cell: (row) =>
                  row.revokedAt ? null : (
                    <RowMenu label={t('actionsFor', { name: row.name })}>
                      <DropdownMenuItem
                        variant="danger"
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await data(client()['access-tokens'][':id'].$delete({ param: { id: row.id } }));
                            await refresh();
                          })
                        }
                      >
                        {t('revoke')}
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
            <DialogTitle>{t('create')}</DialogTitle>
            <DialogDescription>{t('createText')}</DialogDescription>
          </DialogHeader>
          <Form
            className="gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                const result = await data(
                  client()['access-tokens'].$post({
                    json: {
                      name,
                      permissions: scopes,
                      expiresAt: expiry ? new Date(expiry + 'T23:59:59').toISOString() : null,
                    },
                  }),
                );
                onCreating(false);
                setSecret(result.secret);
                await refresh();
              });
            }}
          >
            <Field>
              <FieldLabel>{t('name')}</FieldLabel>
              <Input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Fieldset className="gap-2.5">
              <FieldsetLegend className="text-sm font-medium">{t('scopes')}</FieldsetLegend>
              {permissions
                .filter((p) => owner || p !== 'settings')
                .map((p) => (
                  <FieldInline key={p} className="items-center">
                    <Checkbox
                      checked={scopes.includes(p)}
                      onCheckedChange={(on) => setScopes(on ? [...scopes, p] : scopes.filter((s) => s !== p))}
                    />
                    <FieldLabel>{t('scope.' + p)}</FieldLabel>
                  </FieldInline>
                ))}
            </Fieldset>
            <Field>
              <FieldLabel optional={t('optional')}>{t('expires')}</FieldLabel>
              <Input type="date" className="num w-44" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
            </Field>
            {feedback}
            <DialogFooter>
              <Button variant="primary" type="submit" disabled={busy || !scopes.length}>
                {t('issue')}
              </Button>
            </DialogFooter>
          </Form>
        </DialogContent>
      </Dialog>
      {secret && <Secret value={secret} close={() => setSecret('')} />}
    </>
  );
}
