'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Download, MoreHorizontal, Trash2 } from 'lucide-react';
import {
  Button,
  FindPill,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  toast,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin } from '../../../platform/http/browser';
/**
 * A person's row actions on the owner side: a ⋯ menu with downloading their data and, last and
 * in red, deleting it after a confirmation.
 */
export function PersonActions({ id, name }: { id: string; name: string }) {
  const t = useTranslations('privacy'),
    [open, setOpen] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="plain" size="icon-sm" aria-label={t('actionsFor', { name })} />}>
          <MoreHorizontal aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLinkItem href={'/api/admin/privacy/users/' + encodeURIComponent(id) + '/export'} download>
            <Download aria-hidden />
            {t('download')}
          </DropdownMenuLinkItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="danger" onClick={() => setOpen(true)}>
            <Trash2 aria-hidden />
            {t('deleteMenu')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDelete id={id} name={name} open={open} onOpenChange={setOpen} />
    </>
  );
}

/** Delete a person's data (the owner side, with `id`) or ask for it (a learner). */
export function DeleteControl({ id, name }: { id?: string; name: string }) {
  const t = useTranslations('privacy'),
    [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="danger-ghost" size={id ? 'sm' : 'md'} aria-label={id ? t('deleteFor', { name }) : undefined} onClick={() => setOpen(true)}>
        {id ? <Trash2 aria-hidden /> : null}
        {t(id ? 'deleteShort' : 'request')}
      </Button>
      <ConfirmDelete id={id} name={name} open={open} onOpenChange={setOpen} />
    </>
  );
}

function ConfirmDelete({
  id,
  name,
  open,
  onOpenChange,
}: {
  id?: string;
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('privacy'),
    router = useRouter(),
    [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(id ? 'delete' : 'request')}</DialogTitle>
          <DialogDescription>{t('consequence', { name })}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="danger"
            size="lg"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const client = api(origin()).api;
              const r = id
                ? await call(client.admin.privacy.users[':id'].$delete({ param: { id } }))
                : await call(client.privacy.deletion.$post());
              setBusy(false);
              if (r.ok) {
                onOpenChange(false);
                toast.success(t(id ? 'deleted' : 'requested'));
                router.refresh();
              } else toast.error(t(r.code === 'last_owner' ? 'lastOwner' : 'error'));
            }}
          >
            {t(id ? 'confirm' : 'request')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The search for anyone's data: Enter searches (no button), the address keeps the query. */
export function PersonSearch({ initial }: { initial: string }) {
  const t = useTranslations('privacy'),
    router = useRouter(),
    [value, setValue] = useState(initial);
  return (
    <form
      role="search"
      className="w-full"
      onSubmit={(e) => {
        e.preventDefault();
        const q = value.trim();
        router.push(q ? '?q=' + encodeURIComponent(q) : '?');
      }}
    >
      <FindPill label={t('search')} placeholder={t('searchPlaceholder')} value={value} onValueChange={setValue} />
    </form>
  );
}
