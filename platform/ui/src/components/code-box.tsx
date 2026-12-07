'use client';

import * as React from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '../lib/utils';
import { IconButton } from './overlay';
import { toast } from './toast';

/** Where a long address may be cut: everything before its last path part (two when the last is short). */
function splitTail(value: string): [string, string] {
  const scheme = value.indexOf('://');
  const from = scheme < 0 ? 0 : value.indexOf('/', scheme + 3);
  let cut = value.lastIndexOf('/');
  if (from < 0 || cut <= from) return [value.slice(0, -12), value.slice(-12)];
  const before = value.lastIndexOf('/', cut - 1);
  if (value.length - cut < 12 && before > from) cut = before;
  return [value.slice(0, cut), value.slice(cut)];
}

/**
 * A long value (an address, a key) on one line, left to right, never broken across lines: when it is
 * wider than its room, its middle gives way to an ellipsis ("https://school.example/…/webhook") and
 * its end stays readable. The whole value is in the title and is what gets copied or selected.
 */
export function MiddleTruncate({ value, className }: { value: string; className?: string }) {
  const [head, tail] = splitTail(value);
  return (
    <bdi dir="ltr" title={value} className={cn('ltr-run flex max-w-full min-w-0 whitespace-nowrap', className)}>
      {/* Not `truncate`: phone tables let truncated text wrap, and this value must never wrap. */}
      <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">{head}</span>
      <span className="shrink-0">{tail}</span>
    </bdi>
  );
}

/**
 * A read-only value to paste elsewhere (a webhook or redirect address, an API address): a code box on
 * one line, shortened in the middle when it does not fit, with the copy button beside it at every
 * width. Labels come from the caller: the button's name, the toast after copying and on failure.
 */
export function CodeBox({
  value,
  copyLabel,
  copied,
  failed,
  className,
  ...props
}: {
  value: string;
  /** The copy button's accessible name, such as "Copy webhook address". */
  copyLabel: string;
  /** The toast after copying. */
  copied: string;
  /** The toast when the browser refuses the clipboard. */
  failed: string;
  className?: string;
} & Pick<React.ComponentProps<'div'>, 'id' | 'aria-labelledby'>) {
  const [done, setDone] = React.useState(false);
  return (
    <div data-slot="code-box" className={cn('flex w-full min-w-0 items-center gap-2', className)} {...props}>
      <code dir="ltr" className="flex h-10 min-w-0 flex-1 items-center rounded-md bg-surface-2 px-3 font-mono text-sm text-fg select-all">
        <MiddleTruncate value={value} />
      </code>
      <IconButton
        type="button"
        label={copyLabel}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setDone(true);
            toast.success(copied);
          } catch {
            toast.error(failed);
          }
        }}
      >
        {done ? <Check aria-hidden /> : <Copy aria-hidden />}
      </IconButton>
    </div>
  );
}
