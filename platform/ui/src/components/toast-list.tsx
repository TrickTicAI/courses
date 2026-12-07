'use client';

import * as React from 'react';
import { Toast } from '@base-ui/react/toast';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { cn } from '../lib/utils';

import type { Tone } from './toast';

const icons: Record<Tone, React.ReactNode> = {
  success: <CircleCheck aria-hidden className="size-5 text-success" />,
  error: <CircleAlert aria-hidden className="size-5 text-danger" />,
  warning: <TriangleAlert aria-hidden className="size-5 text-warning" />,
  info: <Info aria-hidden className="size-5 text-info" />,
};

export default function ToastList({ closeLabel }: { closeLabel: string }) {
  const { toasts } = Toast.useToastManager();
  return toasts.map((item) => (
    <Toast.Root
      key={item.id}
      toast={item}
      swipeDirection="down"
      className={cn(
        // Clicks pass through the card to whatever it covers, such as a form's Add button: a
        // result note must never block the next action. Only its own buttons take the pointer;
        // it still closes from its close button (F6 reaches it from the keyboard) or its timeout.
        // As wide as its words (up to the viewport's width), centred; a one-line note centres its
        // icon and close button on the line, a note with a description keeps them at the top.
        'pointer-events-none flex w-fit max-w-full min-w-[min(16rem,100%)] gap-3 rounded-md border border-line-raised bg-raised py-2.5 ps-4 pe-2.5 text-fg shadow-float',
        item.description ? 'items-start' : 'items-center',
        'transition-[translate] duration-(--motion-base) ease-out',
        'data-starting-style:translate-y-3 data-ending-style:translate-y-3',
      )}
    >
      {item.type && item.type in icons ? <span className={cn('flex shrink-0', item.description && 'mt-1.5')}>{icons[item.type as Tone]}</span> : null}
      <Toast.Content className={cn('flex min-w-0 flex-1 flex-col gap-0.5', item.description && 'py-1')}>
        <Toast.Title className="text-base font-semibold text-fg" />
        <Toast.Description className="text-sm text-fg-2" />
      </Toast.Content>
      <Toast.Action className="pointer-events-auto h-8 shrink-0 self-center rounded-sm bg-brand px-3.5 text-sm font-medium text-on-brand outline-none hover:bg-brand-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" />
      <Toast.Close
        aria-label={closeLabel}
        className="pointer-events-auto flex size-8 shrink-0 items-center justify-center rounded-full text-fg-3 outline-none hover:bg-surface-2 hover:text-fg focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X aria-hidden className="size-4" />
      </Toast.Close>
    </Toast.Root>
  ));
}
