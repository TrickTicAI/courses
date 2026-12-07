'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Fingerprint, ShieldCheck } from 'lucide-react';
import { Button, toast } from '@platform/ui';
export function SignInOptions({
  provider,
  next,
  onSuccess,
}: {
  provider: { id: string; name: string } | null;
  next: string;
  onSuccess: () => void;
}) {
  const t = useTranslations('accounts.security'),
    [busy, setBusy] = useState(false);
  async function start(sso: boolean) {
    setBusy(true);
    try {
      const { securityClient } = await import('./auth-security-client');
      if (sso && provider) {
        const r = await securityClient.signIn.social({ provider: provider.id, callbackURL: next });
        if (r.error) toast.error(t('failure'));
      } else {
        const r = await securityClient.signIn.passkey();
        if (r.error) toast.error(t('failure'));
        else onSuccess();
      }
    } catch {
      toast.error(t('failure'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button variant="secondary" className="border border-line-field shadow-none" block disabled={busy} onClick={() => start(false)}>
        <Fingerprint aria-hidden />
        {t('passkey')}
      </Button>
      {provider && (
        <Button variant="secondary" className="border border-line-field shadow-none" block disabled={busy} onClick={() => start(true)}>
          <ShieldCheck aria-hidden />
          {t('sso', { name: provider.name })}
        </Button>
      )}
    </>
  );
}
