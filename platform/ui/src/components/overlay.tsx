'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { X } from 'lucide-react';
import { cn } from '../lib/utils';
import { useUiStrings } from '../lib/strings';
import { Button } from './button';

/* ---------- Dialog ---------- */

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

const backdrop =
  'fixed inset-0 z-50 bg-scrim duration-(--motion-base) data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0';

function CloseX({ className }: { className?: string }) {
  const t = useUiStrings();
  return (
    <DialogPrimitive.Close
      data-slot="dialog-x"
      render={<Button variant="plain" size="icon-sm" aria-label={t.close} className={className} />}
    >
      <X aria-hidden />
    </DialogPrimitive.Close>
  );
}

/**
 * Where focus goes back when a window closes: the element focused before it opened. Base UI knows
 * that only for a DialogTrigger; windows opened from an ordinary button (controlled `open`) would
 * otherwise drop keyboard users at the top of the page (WCAG 2.4.3).
 */
function useOpener() {
  const last = React.useRef<HTMLElement | null>(null);
  React.useEffect(() => {
    const remember = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && !target.closest('[role=dialog],[role=alertdialog]')) last.current = target;
    };
    document.addEventListener('focusin', remember);
    return () => document.removeEventListener('focusin', remember);
  }, []);
  return React.useCallback(() => (last.current?.isConnected ? last.current : true), []);
}

/**
 * A centred window: its title and ✕ on the first line, its body, and one
 * full-width main action. Focus is trapped inside and returns to the trigger.
 * On a phone it rises from the bottom as a sheet.
 */
export function DialogContent({
  className,
  children,
  size = 'md',
  keepMounted = false,
  ...props
}: DialogPrimitive.Popup.Props & { size?: 'sm' | 'md' | 'lg'; keepMounted?: boolean }) {
  const opener = useOpener();
  return (
    <DialogPrimitive.Portal keepMounted={keepMounted}>
      <DialogPrimitive.Backdrop className={backdrop} />
      <DialogPrimitive.Popup
        finalFocus={opener}
        data-slot="dialog-content"
        className={cn(
          'fixed z-50 flex max-h-[min(90dvh,48rem)] flex-col gap-5 overflow-y-auto bg-raised p-5 text-fg shadow-overlay outline-none',
          'inset-x-0 bottom-0 rounded-t-xl pb-[max(1.5rem,env(safe-area-inset-bottom))]',
          'sm:inset-x-auto sm:bottom-auto sm:start-1/2 sm:top-1/2 sm:w-[calc(100%-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:rtl:translate-x-1/2',
          size === 'sm' && 'sm:max-w-sm',
          size === 'md' && 'sm:max-w-lg',
          size === 'lg' && 'sm:max-w-3xl',
          'duration-(--motion-base) data-open:animate-in data-open:fade-in-0 data-open:slide-in-from-bottom-8 sm:data-open:slide-in-from-bottom-0 sm:data-open:zoom-in-95',
          'data-closed:animate-out data-closed:fade-out-0 data-closed:slide-out-to-bottom-8 sm:data-closed:slide-out-to-bottom-0 sm:data-closed:zoom-out-95',
          className,
        )}
        {...props}
      >
        {children}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

/** A pre-rendered form that the browser opens in its modal layer. */
export function FormDialog({
  dialogRef, title, description, children,
}: {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  const strings = useUiStrings();
  const id = React.useId();
  const [host, setHost] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => setHost(document.body), []);
  if (!host) return null;
  return createPortal(
    <dialog
      ref={dialogRef}
      aria-labelledby={id + '-title'}
      aria-describedby={id + '-description'}
      closedby="any"
      className="invisible fixed inset-x-0 top-auto bottom-0 mx-auto flex max-h-[90dvh] flex-col gap-5 [contain:content] open:visible w-full max-w-none overflow-y-auto overscroll-contain rounded-t-xl bg-raised p-5 text-fg shadow-overlay backdrop:bg-scrim sm:inset-y-0 sm:my-auto sm:w-[calc(100%-2rem)] sm:max-w-lg sm:rounded-xl"
    >
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 id={id + '-title'} className="text-md font-semibold text-fg">{title}</h2>
          <p id={id + '-description'} className="text-base text-fg-2">{description}</p>
        </div>
        <Button variant="plain" size="icon-sm" className="-me-2 -mt-1.5" aria-label={strings.close}
          onClick={() => dialogRef.current?.close()}>
          <X aria-hidden />
        </Button>
      </div>
      {children}
    </dialog>,
    host,
  );
}

export function DialogHeader({ className, children, ...props }: React.ComponentProps<'div'>) {
  return (
    <div data-slot="dialog-header" className={cn('flex items-start gap-3', className)} {...props}>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">{children}</div>
      <CloseX className="-me-2 -mt-1.5" />
    </div>
  );
}

export function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return <DialogPrimitive.Title data-slot="dialog-title" className={cn('text-md font-semibold text-fg', className)} {...props} />;
}

export function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
  return <DialogPrimitive.Description data-slot="dialog-description" className={cn('text-base text-fg-2', className)} {...props} />;
}

export function DialogBody({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="dialog-body" className={cn('flex flex-col gap-5', className)} {...props} />;
}

/** One main action, full width, words only. */
export function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="dialog-footer" className={cn('flex flex-col gap-2 pt-1 *:w-full', className)} {...props} />;
}

/** A form mounted with its page. showModal() moves it into the top layer and manages focus. */
export function NativeFormDialog({
  dialogRef, id, title, description, children,
}: {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  id: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  const t = useUiStrings();
  return (
    <dialog
      ref={dialogRef}
      id={id}
      role="dialog"
      closedby="any"
      aria-labelledby={id + '-title'}
      aria-describedby={id + '-description'}
      className="fixed inset-x-0 top-auto bottom-0 m-0 hidden max-h-[min(90dvh,48rem)] w-full max-w-full flex-col gap-5 overflow-y-auto rounded-t-xl bg-raised p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-fg shadow-overlay outline-none open:flex backdrop:bg-scrim sm:inset-0 sm:m-auto sm:w-[calc(100%-2rem)] sm:max-w-lg sm:rounded-xl"
    >
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h2 id={id + '-title'} className="text-md font-semibold text-fg">{title}</h2>
          <p id={id + '-description'} className="text-base text-fg-2">{description}</p>
        </div>
        <Button variant="plain" size="icon-sm" aria-label={t.close} className="-me-2 -mt-1.5" onClick={() => dialogRef.current?.close()}>
          <X aria-hidden />
        </Button>
      </div>
      {children}
    </dialog>
  );
}

/* ---------- Sheet ---------- */

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

/**
 * A panel that slides in: from the inline end on a computer (or the start, for
 * navigation), from the bottom on a phone when `side="bottom"`.
 */
export function SheetContent({
  className,
  children,
  side = 'end',
  title,
  description,
  ...props
}: DialogPrimitive.Popup.Props & {
  side?: 'start' | 'end' | 'bottom';
  title: React.ReactNode;
  description?: React.ReactNode;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop className={backdrop} />
      <DialogPrimitive.Popup
        data-slot="sheet-content"
        data-side={side}
        className={cn(
          'fixed z-50 flex flex-col bg-raised text-fg shadow-overlay outline-none duration-(--motion-base) ease-out',
          'data-open:animate-in data-closed:animate-out data-open:fade-in-0 data-closed:fade-out-0',
          side === 'end' &&
            'inset-y-0 end-0 w-[min(26rem,calc(100%-3rem))] border-s border-line data-open:slide-in-from-end data-closed:slide-out-to-end',
          side === 'start' &&
            'inset-y-0 start-0 w-[min(20rem,calc(100%-3rem))] border-e border-line data-open:slide-in-from-start data-closed:slide-out-to-start',
          side === 'bottom' &&
            'inset-x-0 bottom-0 max-h-[85dvh] rounded-t-xl pb-[env(safe-area-inset-bottom)] data-open:slide-in-from-bottom data-closed:slide-out-to-bottom',
          className,
        )}
        {...props}
      >
        {side === 'bottom' ? <div aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-line-strong" /> : null}
        <div className="flex items-start gap-3 px-5 pt-4 pb-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <DialogPrimitive.Title className="text-md font-semibold">{title}</DialogPrimitive.Title>
            {description ? <DialogPrimitive.Description className="text-sm text-fg-3">{description}</DialogPrimitive.Description> : null}
          </div>
          <CloseX className="-me-2" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

/* ---------- Popover ---------- */

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverClose = PopoverPrimitive.Close;

export function PopoverContent({
  className,
  side = 'bottom',
  align = 'start',
  sideOffset = 8,
  ...props
}: PopoverPrimitive.Popup.Props & Pick<PopoverPrimitive.Positioner.Props, 'side' | 'align' | 'sideOffset'>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner side={side} align={align} sideOffset={sideOffset} className="isolate z-50">
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          className={cn(
            'w-80 max-w-(--available-width) origin-(--transform-origin) rounded-lg border border-line-raised bg-raised p-4 text-fg shadow-float outline-none',
            'duration-(--motion-fast) data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
            className,
          )}
          {...props}
        />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

export const PopoverTitle = ({ className, ...props }: PopoverPrimitive.Title.Props) => (
  <PopoverPrimitive.Title className={cn('text-base font-semibold', className)} {...props} />
);
export const PopoverDescription = ({ className, ...props }: PopoverPrimitive.Description.Props) => (
  <PopoverPrimitive.Description className={cn('mt-1 text-sm text-fg-2', className)} {...props} />
);

/* ---------- Tooltip ---------- */

export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export function TooltipContent({
  className,
  side = 'top',
  sideOffset = 6,
  ...props
}: TooltipPrimitive.Popup.Props & Pick<TooltipPrimitive.Positioner.Props, 'side' | 'sideOffset'>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner side={side} sideOffset={sideOffset} className="isolate z-50">
        <TooltipPrimitive.Popup
          data-slot="tooltip-content"
          className={cn(
            'max-w-64 origin-(--transform-origin) rounded-sm bg-fg px-2.5 py-1.5 text-sm text-surface',
            'duration-(--motion-fast) data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0',
            className,
          )}
          {...props}
        />
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  );
}

/** An icon button with its tooltip: the label is both the name and the tip. */
export function IconButton({
  label,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<Button variant="plain" size="icon-sm" aria-label={label} {...props} />}>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
