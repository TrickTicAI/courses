'use client';
/** The owner's teaching screens: forms that save from a panel's foot, switches that save on change, row menus and windows. */
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { MoreHorizontal } from 'lucide-react';
import {
  Alert,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  InfoTip,
  Panel,
  Switch,
  toast,
  cn,
} from '@platform/ui';

/** Posts to the API; says what happened in a toast and refreshes the page's data. */
export function useSend() {
  const t = useTranslations('learning');
  const router = useRouter();
  return React.useCallback(
    async (path: string, data: unknown, done?: string) => {
      try {
        const response = await fetch('/api/' + path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(data),
        });
        if (!response.ok) throw Error('failedSave');
        router.refresh();
        // An empty message saves quietly (the first of two saves behind one button).
        if (done !== '') toast.success(done ?? t('saved'));
        return true;
      } catch {
        toast.error(t('failedSave'));
        return false;
      }
    },
    [router, t],
  );
}

/** A form inside a panel: its fields, then the panel's foot with the one save button at the end. */
export function PanelForm({
  path,
  payload,
  label,
  title,
  icon,
  info,
  action,
  className,
  children,
}: {
  path: string;
  payload: (form: FormData) => unknown;
  label: string;
  title: string;
  icon?: React.ReactNode;
  info?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const t = useTranslations('learning');
  const send = useSend();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    if (!(await send(path, payload(new FormData(event.currentTarget))))) setError(t('failedSave'));
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className={className}>
      <Panel
        title={title}
        icon={icon}
        info={info}
        action={action}
        className="h-full"
        footer={
          <Button type="submit" variant="primary" disabled={busy}>
            {label}
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          {children}
          {error ? <Alert tone="danger" title={error} /> : null}
        </div>
      </Panel>
    </form>
  );
}

/** An on/off setting: its label (and ⓘ) at the start, the switch at the end; saves as soon as it changes. */
export function AutoSwitch({
  path,
  data = {},
  label,
  info,
  enabled,
  icon,
}: {
  path: string;
  data?: Record<string, unknown>;
  label: string;
  info?: React.ReactNode;
  enabled: boolean;
  icon?: React.ReactNode;
}) {
  const send = useSend();
  const id = React.useId();
  const [on, setOn] = React.useState(enabled);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => setOn(enabled), [enabled]);
  return (
    <div className="flex min-h-11 items-center gap-3">
      {icon ? <span aria-hidden className="flex size-5 shrink-0 items-center justify-center text-fg-3 [&_svg]:size-5">{icon}</span> : null}
      <span className="flex min-w-0 flex-1 items-center gap-1">
        <label id={id} className="text-base text-fg">
          {label}
        </label>
        {info ? <InfoTip about={label}>{info}</InfoTip> : null}
      </span>
      <Switch
        aria-labelledby={id}
        checked={on}
        disabled={busy}
        onCheckedChange={async (value) => {
          setOn(value);
          setBusy(true);
          if (!(await send(path, { ...data, enabled: value }))) setOn(!value);
          setBusy(false);
        }}
      />
    </div>
  );
}

export type RowAction = { label: string; path: string; data: Record<string, unknown>; danger?: boolean; icon?: React.ReactNode };

/** A row's ⋯ menu: each item posts its change. */
export function RowMenu({ label, actions }: { label: string; actions: RowAction[] }) {
  const send = useSend();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="plain" size="icon-sm" aria-label={label} />}>
        <MoreHorizontal aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {actions.map((a) => (
          <DropdownMenuItem key={a.label} variant={a.danger ? 'danger' : undefined} onClick={() => void send(a.path, a.data)}>
            {a.icon}
            {a.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A button that opens a window asking for everything, with one full-width main action. */
export function DialogForm({
  trigger,
  title,
  description,
  submit,
  path,
  payload,
  done,
  open: controlled,
  onOpenChange,
  children,
}: {
  trigger?: React.ReactElement;
  title: string;
  description?: string;
  submit: string;
  path: string;
  payload: (form: FormData) => unknown;
  done?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
}) {
  const t = useTranslations('learning');
  const send = useSend();
  const [own, setOwn] = React.useState(false);
  const open = controlled ?? own;
  const setOpen = onOpenChange ?? setOwn;
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    if (await send(path, payload(new FormData(event.currentTarget)), done)) setOpen(false);
    else setError(t('failedSave'));
    setBusy(false);
  }
  return (
    <>
      {trigger ? React.cloneElement(trigger as React.ReactElement<{ onClick?: () => void }>, { onClick: () => setOpen(true) }) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <form onSubmit={save} className="flex flex-col gap-5">
            <DialogBody>
              {children}
              {error ? <Alert tone="danger" title={error} /> : null}
            </DialogBody>
            <DialogFooter>
              <Button type="submit" variant="primary" size="lg" block disabled={busy}>
                {submit}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** One quiet button that posts one change (hide a review, show it again). */
export function SendButton({
  path,
  data,
  label,
  name,
  icon,
}: {
  path: string;
  data: Record<string, unknown>;
  label: string;
  /** Says which row the button acts on, for screen readers. */
  name?: string;
  icon?: React.ReactNode;
}) {
  const send = useSend();
  const [busy, setBusy] = React.useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={busy}
      aria-label={name ? `${label}: ${name}` : undefined}
      onClick={async () => {
        setBusy(true);
        await send(path, data);
        setBusy(false);
      }}
    >
      {icon}
      {label}
    </Button>
  );
}

/**
 * A long list on a phone: the first few items, then one button that shows the rest. Wider screens
 * show everything. Pass the list's own classes; its children are the items.
 */
export function PhoneMore({ className, more, total, children }: { className?: string; more: string; total: number; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const first = 3;
  return (
    <>
      <ul data-open={open || undefined} className={cn(className, 'max-sm:[&:not([data-open])>li:nth-child(n+4)]:hidden')}>
        {children}
      </ul>
      {total > first && !open ? (
        <Button variant="secondary" className="w-full sm:hidden" onClick={() => setOpen(true)}>
          {more}
        </Button>
      ) : null}
    </>
  );
}
