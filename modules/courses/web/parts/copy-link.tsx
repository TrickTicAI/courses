'use client';

import { Copy, Link2 } from 'lucide-react';
import { Button, IconButton, toast } from '@platform/ui';

type CopyLabels = { label: string; done: string; failed: string };

async function copy(value: string, done: string, failed: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(done);
  } catch {
    toast.error(failed);
  }
}

export function CopyLink({ label, done, failed }: CopyLabels) {
  return (
    <Button variant="secondary" onClick={() => copy(window.location.href, done, failed)}>
      <Link2 aria-hidden />
      {label}
    </Button>
  );
}

export function CopyNumber({ value, label, done, failed }: CopyLabels & { value: string }) {
  return (
    <IconButton label={label} onClick={() => copy(value, done, failed)}>
      <Copy aria-hidden />
    </IconButton>
  );
}
