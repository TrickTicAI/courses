'use client';
/** A course's learners: search and a group filter on the panel's line, then a table that stacks on a phone. */
import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  Avatar,
  Badge,
  DataTable,
  EmptyState,
  FindPill,
  Ltr,
  Panel,
  Progress,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  art,
  type Column,
} from '@platform/ui';

export type RosterRow = { id: string; name: string; email: string; joined: string; groups: string[]; percent: number };

export function OwnerRoster({
  rows,
  groups,
  group: initial,
  locale,
}: {
  rows: RosterRow[];
  groups: { id: string; name: string }[];
  group?: string;
  locale: string;
}) {
  const t = useTranslations('learning');
  const [query, setQuery] = React.useState('');
  const [group, setGroup] = React.useState(groups.some((g) => g.id === initial) ? initial! : '');
  const groupName = new Map(groups.map((g) => [g.id, g.name]));
  const q = query.trim().toLocaleLowerCase();
  const shown = rows.filter(
    (r) => (!group || r.groups.includes(group)) && (!q || (r.name + ' ' + r.email).toLocaleLowerCase().includes(q)),
  );
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  const items = [{ value: '', label: t('all') }, ...groups.map((g) => ({ value: g.id, label: g.name }))];
  const columns: Column<RosterRow>[] = [
    {
      key: 'name',
      header: t('learner'),
      primary: true,
      cell: (r) => (
        <span className="flex min-w-0 items-center gap-3">
          <Avatar name={r.name} decorative />
          <span className="flex min-w-0 flex-col">
            <span dir="auto" className="truncate font-medium text-fg">{r.name}</span>
            <Ltr className="truncate text-sm font-normal text-fg-3">{r.email}</Ltr>
          </span>
        </span>
      ),
    },
    {
      key: 'group',
      header: t('group'),
      cell: (r) =>
        r.groups.length ? (
          <span className="inline-flex flex-wrap gap-1">
            {r.groups.map((g) => (
              <Badge key={g}>{groupName.get(g)}</Badge>
            ))}
          </span>
        ) : (
          <span className="text-fg-3">–</span>
        ),
    },
    {
      key: 'progress',
      header: t('progress'),
      cell: (r) => (
        <span className="flex w-full min-w-28 items-center gap-2 md:w-40">
          <Progress
            value={r.percent}
            size="sm"
            tone={r.percent === 100 ? 'success' : 'brand'}
            aria-label={t('progressOf', { name: r.name })}
            className="flex-1"
          />
          <span className="num w-10 text-end text-sm text-fg-2">{r.percent}%</span>
        </span>
      ),
    },
    { key: 'joined', header: t('joined'), align: 'center', hideWhenStacked: true, cell: (r) => <span className="num whitespace-nowrap">{date.format(new Date(r.joined))}</span> },
  ];
  return (
    <Panel
      flush
      title={t('roster')}
      count={rows.length}
      toolbar={
        rows.length ? (
          <FindPill label={t('findLearner')} value={query} onValueChange={setQuery}>
            {groups.length ? (
              <Select items={items} value={group} onValueChange={(v) => setGroup(String(v ?? ''))}>
                <SelectTrigger aria-label={t('filter')} className="w-auto min-w-40 max-sm:flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {items.map((i) => (
                    <SelectItem key={i.value} value={i.value}>
                      {i.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </FindPill>
        ) : undefined
      }
    >
      {rows.length ? (
        <DataTable caption={t('roster')} columns={columns} rows={shown} rowKey={(r) => r.id} empty={t('emptyRoster')} />
      ) : (
        <EmptyState art={art.people} title={t('noLearners')} description={t('noLearnersText')} />
      )}
    </Panel>
  );
}
