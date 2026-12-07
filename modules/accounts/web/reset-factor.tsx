'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { ShieldOff } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  toast,
} from '@platform/ui';
import { api } from '../../../platform/http/client';
import { call, origin } from '../../../platform/http/browser';
/** Resets a person's second sign-in step after a confirmation; the trigger is a quiet button. */
export function ResetFactor({
  id,
  name,
  className,
  variant = 'plain',
}: {
  id: string;
  name: string;
  className?: string;
  variant?: 'plain' | 'ghost' | 'secondary';
}) {
  const t = useTranslations('accounts.security'),
    [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant={variant} className={className} onClick={() => setOpen(true)}>
        <ShieldOff aria-hidden />
        {t('reset')}
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('reset')}</DialogTitle>
          <DialogDescription>{t('resetConfirm', { name })}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="danger"
            size="lg"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await call(
                api(origin()).api.admin.accounts.users[':id']['reset-factor'].$post({
                  param: { id },
                }),
              );
              setBusy(false);
              if (r.ok) {
                toast.success(t('resetDone'));
                setOpen(false);
              } else toast.error(t('failure'));
            }}
          >
            {t('reset')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
