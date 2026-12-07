'use client';

import { type InterfaceLocale } from '../../../platform/i18n/locales';
import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ResetFactor } from './reset-factor';
import {
  Activity as ActivityIcon,
  ArrowLeft,
  Ban,
  Check,
  Copy,
  Ellipsis,
  FileLock2,
  Globe,
  KeyRound,
  Mail,
  Receipt,
  Rocket,
  Settings,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Ticket,
  Trash2,
  UserCheck,
  UserPlus,
  UserRound,
  X,
} from 'lucide-react';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  FactList,
  Input,
  PageColumns,
  Pagination,
  Panel,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetTrigger,
  UiLink,
  ViewTabs,
  art,
  cn,
  toast,
  type Column,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin } from '../../../platform/http/browser';
import { CopyField, useFailureToast } from './client';
import { EmailText } from './email-text';
import type { PersonRow, PeopleView } from '../server/people';
import type { InvitationView } from './views';

type Locale = InterfaceLocale;
type Role = 'owner' | 'admin' | 'instructor' | 'learner';
interface Invitation {
  id: string;
  email: string | null;
  role: Role;
  courseId: string | null;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  revokedAt: string | null;
}
interface Activity {
  id: string;
  actorId: string | null;
  action: string;
  subject: string;
  createdAt: string;
}

const ROLES: Role[] = ['owner', 'admin', 'instructor', 'learner'];
const roleTone = { owner: 'brand', admin: 'info', instructor: 'info', learner: 'neutral' } as const;

/** The address with some query values replaced (and the rest kept). */
function useHref() {
  const pathname = usePathname();
  const params = useSearchParams();
  return (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes))
      if (value) next.set(key, value);
      else next.delete(key);
    const query = next.toString();
    return query ? `${pathname}?${query}` : pathname;
  };
}

function StatusBadge({
  person,
  short,
}: {
  person: Pick<PersonRow, 'banned' | 'emailVerified'>;
  short?: boolean;
}) {
  const t = useTranslations('accounts.users.status');
  return person.banned ? (
    <Badge tone="danger" dot>
      {t('deactivated')}
    </Badge>
  ) : person.emailVerified ? (
    <Badge tone="success" dot>
      {t('active')}
    </Badge>
  ) : (
    <Badge tone="warning" dot>
      {t(short ? 'unconfirmedShort' : 'unconfirmed')}
    </Badge>
  );
}

type FilterLink = { label: string; count?: number; href: string; current: boolean };

/**
 * The people search: a pill with a filter icon inside its end that opens the views and groups
 * in a sheet (from the end on a computer, from the bottom on a phone).
 */
function PeopleSearch({
  value,
  onValueChange,
  views,
  groups,
  active,
  className,
}: {
  value: string;
  onValueChange: (value: string) => void;
  views: FilterLink[];
  groups: FilterLink[];
  active: number;
  className?: string;
}) {
  const t = useTranslations('accounts.users');
  const wide = useWide();
  const [open, setOpen] = useState(false);
  const options = (items: FilterLink[]) => (
    <ul className="-mx-2 flex flex-col">
      {items.map((item) => (
        <li key={item.href}>
          <UiLink
            href={item.href}
            onClick={() => setOpen(false)}
            aria-current={item.current ? 'true' : undefined}
            className="flex min-h-11 items-center gap-3 rounded-md px-2 text-base text-fg outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring aria-[current=true]:font-medium"
          >
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
            {item.count !== undefined ? (
              <span className="num text-sm text-fg-3">{item.count}</span>
            ) : null}
            <Check
              aria-hidden
              className={cn('size-4 shrink-0 text-brand-text', !item.current && 'invisible')}
            />
          </UiLink>
        </li>
      ))}
    </ul>
  );
  return (
    <div role="search" className={cn('relative w-full min-w-0', className)}>
      <Search
        aria-hidden
        className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-fg-3"
      />
      <Input
        type="search"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        aria-label={t('search')}
        placeholder={t('search')}
        className="rounded-full ps-10 pe-12"
      />
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger
          render={
            <Button
              type="button"
              variant="plain"
              size="icon-sm"
              aria-label={active ? t('filtersActive', { count: active }) : t('filters')}
              className="absolute end-1.5 top-1/2 -translate-y-1/2"
            />
          }
        >
          <SlidersHorizontal aria-hidden />
          {active ? (
            <span aria-hidden className="absolute end-1 top-1 size-2 rounded-full bg-brand" />
          ) : null}
        </SheetTrigger>
        <SheetContent side={wide ? 'end' : 'bottom'} title={t('filters')}>
          <div className="flex flex-col gap-5">
            <section className="flex flex-col gap-1.5">
              <h3 className="text-sm font-medium text-fg-2">{t('show')}</h3>
              {options(views)}
            </section>
            {groups.length ? (
              <section className="flex flex-col gap-1.5 border-t border-line pt-4">
                <h3 className="text-sm font-medium text-fg-2">{t('group')}</h3>
                {options(groups)}
              </section>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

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

/** Role and state changes, shared by the row menu and the open person. */
function useChange(person: PersonRow) {
  const router = useRouter();
  const showFailure = useFailureToast();
  return async (body: { role: Role } | { banned: boolean }, done: string) => {
    const result = await call(
      api(origin()).api.admin.accounts.users[':id'].$patch({
        param: { id: person.id },
        json: body,
      }),
    );
    if (!result.ok) return showFailure(result);
    toast.success(done);
    router.refresh();
  };
}

/* ---------- People: the list, with the open person beside it ---------- */

export function PeopleList({
  locale,
  me,
  users,
  total,
  views,
  view,
  groups,
  group,
  openCourses,
  page,
  pageSize,
  search,
  selected,
  summary,
}: {
  locale: Locale;
  me: { id: string; role: Role };
  users: PersonRow[];
  total: number;
  views: Record<PeopleView, number>;
  view: PeopleView;
  groups: { id: string; name: string }[];
  group?: string;
  openCourses: { id: string; title: string }[];
  page: number;
  pageSize: number;
  search: string;
  selected?: string;
  /** The list's count cards, at the top of the side column on a computer. */
  summary?: ReactNode;
}) {
  const t = useTranslations('accounts.users');
  const tr = useTranslations('accounts.roles');
  const router = useRouter();
  const href = useHref();
  const [term, setTerm] = useState(search);

  useEffect(() => {
    if (term.trim() === search) return;
    const timer = setTimeout(
      () =>
        router.replace(href({ q: term.trim() || undefined, page: undefined, person: undefined })),
      300,
    );
    return () => clearTimeout(timer);
  }, [term, search, router, href]);

  const open = users.find((p) => p.id === selected) ?? users[0];
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  const columns: Column<PersonRow>[] = [
    {
      key: 'person',
      header: t('columns.person'),
      primary: true,
      cell: (p) => (
        <UiLink
          href={href({ person: p.id })}
          className="flex min-w-0 items-center gap-3 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Avatar name={p.name} size="md" decorative />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-medium text-fg">
              {p.name}
              {p.id === me.id ? (
                <span className="ms-1.5 font-normal text-fg-3">{t('you')}</span>
              ) : null}
            </span>
            <EmailText value={p.email} className="text-sm font-normal text-fg-3 rtl:text-end" />
          </span>
        </UiLink>
      ),
    },
    {
      key: 'role',
      header: t('columns.role'),
      align: 'center',
      cell: (p) => <Badge tone={roleTone[p.role]}>{tr(p.role)}</Badge>,
    },
    {
      key: 'status',
      header: t('columns.status'),
      align: 'center',
      cell: (p) => <StatusBadge person={p} />,
    },
    {
      key: 'courses',
      header: t('columns.courses'),
      align: 'center',
      cell: (p) => <span className="num">{p.courses}</span>,
    },
    {
      key: 'joined',
      header: t('columns.joined'),
      align: 'center',
      hideWhenStacked: true,
      cell: (p) => (
        <span className="num whitespace-nowrap">{date.format(new Date(p.createdAt))}</span>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">{t('columns.actions')}</span>,
      actions: true,
      cell: (p) => <PersonMenu me={me} person={p} open={href({ person: p.id })} />,
    },
  ];

  const viewItems = (['all', 'learners', 'team', 'unconfirmed', 'deactivated'] as const).map(
    (v) => ({
      label: t('views.' + v),
      count: views[v],
      href: href({ view: v === 'all' ? undefined : v, page: undefined, person: undefined }),
      current: view === v,
    }),
  );
  const groupItems = [
    {
      label: t('allGroups'),
      href: href({ group: undefined, page: undefined, person: undefined }),
      current: !group,
    },
    ...groups.map((g) => ({
      label: g.name,
      href: href({ group: g.id, page: undefined, person: undefined }),
      current: group === g.id,
    })),
  ];
  const groupName = groups.find((g) => g.id === group)?.name;
  const chips = [
    ...(groupName
      ? [
          {
            key: 'group',
            label: groupName,
            href: href({ group: undefined, page: undefined, person: undefined }),
          },
        ]
      : []),
  ];

  const filterCount = (view !== 'all' ? 1 : 0) + (group ? 1 : 0);
  const list = (
    <Panel
      flush
      icon={<UserRound />}
      title={t('views.' + view)}
      count={total}
      className={cn(selected && 'max-lg:hidden')}
      toolbar={
        <>
          <PeopleSearch
            className="sm:w-90"
            value={term}
            onValueChange={setTerm}
            views={viewItems}
            groups={groups.length ? groupItems : []}
            active={filterCount}
          />
          {chips.map((chip) => (
            <UiLink
              key={chip.key}
              href={chip.href}
              aria-label={t('clearFilter', { name: chip.label })}
              className="inline-flex h-7 items-center gap-1 rounded-full bg-brand-soft ps-3 pe-2 text-sm font-medium text-on-brand-soft outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {chip.label}
              <X aria-hidden className="size-3.5" />
            </UiLink>
          ))}
        </>
      }
    >
      <ul aria-label={t('tabs.people')} className="flex flex-col divide-y divide-line sm:hidden">
        {users.length ? (
          users.map((p) => (
            <li key={p.id}>
              <UiLink
                href={href({ person: p.id })}
                aria-current={p.id === open?.id && selected ? 'true' : undefined}
                className="flex min-w-0 items-center gap-3 px-4 py-2.5 outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <Avatar name={p.name} size="sm" decorative />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex min-w-0 items-start justify-between gap-2">
                    <span className="min-w-0 font-medium wrap-anywhere text-fg">
                      {p.name}
                      {p.id === me.id ? (
                        <span className="ms-1.5 font-normal text-fg-3">{t('you')}</span>
                      ) : null}
                    </span>
                    <span className="shrink-0">
                      <StatusBadge person={p} short />
                    </span>
                  </span>
                  <EmailText value={p.email} className="text-sm text-fg-3 rtl:text-end" />
                </span>
              </UiLink>
            </li>
          ))
        ) : (
          <li>
            <EmptyState size="sm" art={art.search} title={search ? t('noMatch') : t('emptyView')} />
          </li>
        )}
      </ul>
      <DataTable
        className="max-sm:hidden"
        caption={t('tabs.people')}
        columns={columns}
        rows={users}
        rowKey={(p) => p.id}
        selectedKey={open?.id}
        empty={
          <EmptyState size="sm" art={art.search} title={search ? t('noMatch') : t('emptyView')} />
        }
      />
      {pages > 1 ? (
        <div className="flex justify-center border-t border-line px-5 py-3">
          <Pagination
            page={page}
            count={pages}
            hrefFor={(n) => href({ page: String(n), person: undefined })}
          />
        </div>
      ) : null}
    </Panel>
  );
  if (!open) return list;
  return (
    <PageColumns
      asideLabel={open.name}
      aside={
        <div className={cn('flex flex-col gap-3', !selected && 'max-lg:hidden')}>
          {summary ? <div className="max-lg:hidden">{summary}</div> : null}
          <UiLink
            href={href({ person: undefined })}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-fg-2 hover:text-fg lg:hidden"
          >
            <ArrowLeft aria-hidden className="icon-dir size-4" />
            {t('back')}
          </UiLink>
          <PersonCard
            key={open.id}
            locale={locale}
            me={me}
            person={open}
            courses={open.id === (selected ?? users[0]?.id) ? openCourses : []}
          />
        </div>
      }
    >
      {list}
    </PageColumns>
  );
}

/** The ⋯ at a person's row end: open, copy the address, switch the account off or on. */
function PersonMenu({
  me,
  person,
  open,
}: {
  me: { id: string; role: Role };
  person: PersonRow;
  open: string;
}) {
  const t = useTranslations('accounts.users');
  const change = useChange(person);
  const manageable = (me.role === 'owner' || person.role === 'learner') && person.id !== me.id;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="plain"
            size="icon-sm"
            aria-label={t('actionsFor', { name: person.name })}
          />
        }
      >
        <Ellipsis aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLinkItem href={open}>
          <UserRound aria-hidden />
          {t('open')}
        </DropdownMenuLinkItem>
        <DropdownMenuItem
          onClick={async () => {
            await navigator.clipboard.writeText(person.email).catch(() => undefined);
            toast.success(t('emailCopied'));
          }}
        >
          <Copy aria-hidden />
          {t('copyEmail')}
        </DropdownMenuItem>
        {manageable ? (
          <>
            <DropdownMenuSeparator />
            {person.banned ? (
              <DropdownMenuItem onClick={() => change({ banned: false }, t('activated'))}>
                <UserCheck aria-hidden />
                {t('activate')}
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => change({ banned: true }, t('deactivated'))}>
                <Ban aria-hidden />
                {t('deactivate')}
              </DropdownMenuItem>
            )}
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PersonCard({
  locale,
  me,
  person,
  courses,
}: {
  locale: Locale;
  me: { id: string; role: Role };
  person: PersonRow;
  courses: { id: string; title: string }[];
}) {
  const t = useTranslations('accounts.users');
  const tr = useTranslations('accounts.roles');
  const router = useRouter();
  const showFailure = useFailureToast();
  const change = useChange(person);
  const [removing, setRemoving] = useState(false);
  const [resetUrl, setResetUrl] = useState<string | null>(null);
  // Admins manage learners; owners manage everyone.
  const manageable = me.role === 'owner' || person.role === 'learner';
  const self = person.id === me.id;
  const client = () => api(origin()).api.admin.accounts.users;
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  const when = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });

  async function remove() {
    const result = await call(client()[':id'].$delete({ param: { id: person.id } }));
    setRemoving(false);
    if (!result.ok) return showFailure(result);
    toast.success(t('deleted'));
    router.replace(window.location.pathname);
    router.refresh();
  }
  async function issueReset() {
    const result = await call(
      client()[':id']['reset-link'].$post({ param: { id: person.id }, json: { locale } }),
    );
    if (!result.ok) return showFailure(result);
    setResetUrl(result.data.url);
    router.refresh();
  }

  return (
    <Panel
      footer={
        manageable ? (
          <Button variant="danger" onClick={() => setRemoving(true)} disabled={self} className="max-sm:w-full">
            <Trash2 aria-hidden />
            {t('delete')}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col items-center gap-2 pt-1 text-center">
        <Avatar name={person.name} size="lg" decorative />
        <h2 className="max-w-full text-lg font-semibold wrap-anywhere text-fg">
          {person.name}
          {self ? <span className="ms-2 text-base font-normal text-fg-3">{t('you')}</span> : null}
        </h2>
        <EmailText value={person.email} className="max-w-full text-sm text-fg-2" />
        <div className="flex flex-wrap justify-center gap-1.5">
          <Badge tone={roleTone[person.role]}>{tr(person.role)}</Badge>
          <StatusBadge person={person} />
        </div>
      </div>

      <FactList
        className="grid-cols-[minmax(0,8rem)_minmax(0,1fr)] border-t border-line pt-4 text-sm"
        items={[
          {
            label: t('facts.joined'),
            value: <span className="num">{date.format(new Date(person.createdAt))}</span>,
          },
          {
            label: t('facts.lastSeen'),
            value: person.lastSeen ? (
              <span className="num">{when.format(new Date(person.lastSeen))}</span>
            ) : (
              t('facts.never')
            ),
          },
          {
            label: t('facts.twoStep'),
            value: person.twoFactorEnabled ? t('facts.on') : t('facts.off'),
          },
          {
            label: t('facts.courses'),
            value: courses.length ? (
              <ul className="flex flex-col gap-0.5">
                {courses.map((c) => (
                  <li key={c.id} className="wrap-break-word">
                    {c.title}
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-fg-3">{t('facts.noCourses')}</span>
            ),
          },
        ]}
      />

      {manageable ? (
        <div className="flex flex-col gap-4 border-t border-line pt-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-fg" id={`role-${person.id}`}>
              {t('changeRole')}
            </span>
            <Select
              value={person.role}
              onValueChange={(value) =>
                value !== person.role &&
                change({ role: value as Role }, t('roleChanged', { role: tr(value as Role) }))
              }
              items={ROLES.map((r) => ({ value: r, label: tr(r) }))}
            >
              <SelectTrigger aria-labelledby={`role-${person.id}`} className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r} value={r} disabled={me.role !== 'owner' && r !== 'learner'}>
                    {tr(r)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div role="group" aria-label={t('actionsFor', { name: person.name })} className="flex flex-col gap-2">
            <Button variant="ghost" block className="justify-start" onClick={issueReset}>
              <KeyRound aria-hidden />
              {t('resetLink')}
            </Button>
            <ResetFactor id={person.id} name={person.name} variant="ghost" className="w-full justify-start" />
            {person.banned ? (
              <Button variant="ghost" block className="justify-start" onClick={() => change({ banned: false }, t('activated'))}>
                <UserCheck aria-hidden />
                {t('activate')}
              </Button>
            ) : (
              <Button
                variant="ghost"
                block
                className="justify-start"
                onClick={() => change({ banned: true }, t('deactivated'))}
                disabled={self}
              >
                <Ban aria-hidden />
                {t('deactivate')}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <Alert tone="info" title={t('ownerOnly')} />
      )}

      <Dialog open={removing} onOpenChange={setRemoving}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>{t('deleteTitle', { name: person.name })}</DialogTitle>
            <DialogDescription>{t('deleteText')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="danger" size="lg" onClick={remove}>
              {t('deleteConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(resetUrl)} onOpenChange={(o) => !o && setResetUrl(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('resetTitle', { name: person.name })}</DialogTitle>
            <DialogDescription>{t('resetText')}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {resetUrl ? <CopyField label={t('resetLinkLabel')} value={resetUrl} /> : null}
          </DialogBody>
          <DialogFooter>
            <Button variant="primary" size="lg" onClick={() => setResetUrl(null)}>
              {t('done')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  );
}

/* ---------- Invitations: one table with its views ---------- */

function invitationState(i: Invitation, now: number) {
  if (i.usedAt) return 'used' as const;
  if (i.revokedAt) return 'revoked' as const;
  return new Date(i.expiresAt).getTime() <= now ? ('expired' as const) : ('active' as const);
}
const stateTone = {
  used: 'success',
  revoked: 'neutral',
  expired: 'warning',
  active: 'info',
} as const;
const inView: Record<InvitationView, (state: ReturnType<typeof invitationState>) => boolean> = {
  all: () => true,
  waiting: (s) => s === 'active',
  accepted: (s) => s === 'used',
  ended: (s) => s === 'expired' || s === 'revoked',
};

export function InvitationsList({
  locale,
  me,
  invitations,
  courses,
  view,
}: {
  locale: Locale;
  me: { id: string; role: Role };
  invitations: Invitation[];
  courses: { id: string; title: string }[];
  view: InvitationView;
}) {
  const t = useTranslations('accounts.invitations');
  const tr = useTranslations('accounts.roles');
  const router = useRouter();
  const href = useHref();
  const showFailure = useFailureToast();
  const [now] = useState(() => Date.now());
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  const courseTitle = Object.fromEntries(courses.map((c) => [c.id, c.title]));
  async function revoke(i: Invitation) {
    const result = await call(
      api(origin()).api.admin.accounts.invitations[':id'].$delete({ param: { id: i.id } }),
    );
    if (!result.ok) return showFailure(result);
    toast.success(t('revoked'));
    router.refresh();
  }
  const course = (i: Invitation) =>
    i.courseId ? (courseTitle[i.courseId] ?? t('removedCourse')) : t('noCourse');
  const counts = Object.fromEntries(
    (Object.keys(inView) as InvitationView[]).map((v) => [
      v,
      invitations.filter((i) => inView[v](invitationState(i, now))).length,
    ]),
  ) as Record<InvitationView, number>;
  const rows = invitations.filter((i) => inView[view](invitationState(i, now)));
  const columns: Column<Invitation>[] = [
    {
      key: 'who',
      header: t('columns.who'),
      primary: true,
      cell: (i) => (
        <span className="flex min-w-0 items-center gap-3">
          <img src={art.people} alt="" aria-hidden className="size-9 shrink-0 object-contain" />
          <span className="flex min-w-0 flex-col">
            {i.email ? (
              <EmailText value={i.email} className="font-medium text-fg rtl:text-end" />
            ) : (
              <span className="font-medium text-fg">{t('anyone')}</span>
            )}
            <span className="truncate text-sm font-normal text-fg-3">
              {t('createdOn', { date: date.format(new Date(i.createdAt)) })}
            </span>
          </span>
        </span>
      ),
    },
    {
      key: 'role',
      header: t('columns.role'),
      align: 'center',
      cell: (i) => <Badge tone={roleTone[i.role]}>{tr(i.role)}</Badge>,
    },
    {
      key: 'course',
      header: t('columns.course'),
      align: 'center',
      cell: (i) => <span className={cn(!i.courseId && 'text-fg-3')}>{course(i)}</span>,
    },
    {
      key: 'expires',
      header: t('expires'),
      align: 'center',
      cell: (i) => (
        <span className="num whitespace-nowrap">
          {invitationState(i, now) === 'active' ? date.format(new Date(i.expiresAt)) : '–'}
        </span>
      ),
    },
    {
      key: 'state',
      header: t('columns.state'),
      align: 'center',
      cell: (i) => {
        const state = invitationState(i, now);
        return (
          <Badge tone={stateTone[state]} dot>
            {t('states.' + state)}
          </Badge>
        );
      },
    },
    {
      key: 'actions',
      header: <span className="sr-only">{t('columns.actions')}</span>,
      actions: true,
      cell: (i) =>
        invitationState(i, now) === 'active' && (me.role === 'owner' || i.role === 'learner') ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="plain"
                  size="icon-sm"
                  aria-label={t('actionsFor', { who: i.email ?? t('anyone') })}
                />
              }
            >
              <Ellipsis aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => revoke(i)}>
                <Ban aria-hidden />
                {t('revoke')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null,
    },
  ];
  return (
    <Panel
      flush
      icon={<Ticket />}
      title={t('title')}
      count={invitations.length}
      info={t('notShownAgain')}
      toolbar={
        <ViewTabs
          label={t('viewsLabel')}
          items={(['all', 'waiting', 'accepted', 'ended'] as const).map((v) => ({
            label: t('views.' + v),
            count: counts[v],
            href: href({ view: v === 'all' ? undefined : v }),
            current: view === v,
          }))}
        />
      }
    >
      {invitations.length ? (
        <DataTable
          caption={t('title')}
          columns={columns}
          rows={rows}
          rowKey={(i) => i.id}
          empty={<EmptyState size="sm" title={t('emptyView')} />}
        />
      ) : (
        <EmptyState
          art={art.people}
          title={t('empty')}
          description={t('emptyText')}
          className="py-12"
        />
      )}
    </Panel>
  );
}

/* ---------- Activity: what happened, day by day ---------- */

const actionIcon = (action: string) => {
  if (action.startsWith('setup.')) return Rocket;
  if (action.startsWith('settings.')) return Settings;
  if (action.startsWith('billing.')) return Receipt;
  if (action.startsWith('pages.')) return Globe;
  if (action.startsWith('broadcasts.')) return Mail;
  if (action.startsWith('privacy.')) return FileLock2;
  if (action === 'accounts.invite' || action === 'accounts.revoke_invitation') return Ticket;
  if (action === 'accounts.redeem' || action === 'accounts.register') return UserPlus;
  if (
    action.startsWith('accounts.role') ||
    action.includes('sign-in') ||
    action.includes('second-step')
  )
    return ShieldCheck;
  if (action === 'accounts.deactivate') return Ban;
  if (action === 'accounts.activate') return UserCheck;
  if (action === 'accounts.delete') return Trash2;
  if (action.includes('reset') || action.includes('password')) return KeyRound;
  if (action.startsWith('accounts.')) return UserRound;
  return ActivityIcon;
};

export function ActivityLog({
  locale,
  audit,
  names,
}: {
  locale: Locale;
  audit: Activity[];
  names: Record<string, string>;
}) {
  const t = useTranslations('accounts.activity');
  const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short' });
  const day = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  const [today] = useState(() => new Date().toDateString());
  const [yesterday] = useState(() => new Date(Date.now() - 86_400_000).toDateString());
  const label = (action: string) => {
    const key = 'actions.' + action.replaceAll('.', '_');
    return t.has(key) ? t(key) : t('other');
  };
  const days: { key: string; title: string; items: Activity[] }[] = [];
  for (const a of audit) {
    const at = new Date(a.createdAt);
    const key = at.toDateString();
    const last = days.at(-1);
    if (last?.key === key) last.items.push(a);
    else
      days.push({
        key,
        title: key === today ? t('today') : key === yesterday ? t('yesterday') : day.format(at),
        items: [a],
      });
  }
  return (
    <Panel flush icon={<ActivityIcon />} title={t('title')} info={t('info')} count={audit.length}>
      {audit.length ? (
        <div className="flex flex-col">
          {days.map((d) => (
            <section key={d.key} aria-label={d.title} className="flex flex-col">
              <h3 className="sticky top-0 z-1 border-b border-line bg-surface-2 px-5 py-2 text-xs font-semibold text-fg-2">
                {d.title}
              </h3>
              <ol className="flex flex-col divide-y divide-line">
                {d.items.map((a) => {
                  const Icon = actionIcon(a.action);
                  const who = a.actorId ? (names[a.actorId] ?? t('removed')) : t('system');
                  const about =
                    names[a.subject] && a.subject !== a.actorId ? names[a.subject] : null;
                  return (
                    <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                      <span
                        aria-hidden
                        className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-fg-2 [&_svg]:size-4"
                      >
                        <Icon />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-base text-fg">
                          {label(a.action)}
                          {about ? <span className="text-fg-2"> · {about}</span> : null}
                        </span>
                        <span className="truncate text-sm text-fg-3">{who}</span>
                      </span>
                      <time dateTime={a.createdAt} className="num shrink-0 text-sm text-fg-3">
                        {time.format(new Date(a.createdAt))}
                      </time>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState icon={<ActivityIcon />} title={t('empty')} className="py-12" />
      )}
    </Panel>
  );
}
