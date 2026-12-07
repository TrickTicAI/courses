'use client';

import * as React from 'react';
import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox';
import { Radio as RadioPrimitive } from '@base-ui/react/radio';
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group';
import { Switch as SwitchPrimitive } from '@base-ui/react/switch';
import { Check, Minus } from 'lucide-react';
import { cn } from '../lib/utils';

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface';

export function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        'peer relative mt-0.5 flex size-[1.125rem] shrink-0 items-center justify-center rounded-xs border border-line-field bg-surface text-on-brand transition-colors duration-(--motion-fast)',
        'after:absolute after:-inset-3 hover:border-fg-3 data-checked:border-brand data-checked:bg-brand data-indeterminate:border-brand data-indeterminate:bg-brand',
        'data-disabled:cursor-not-allowed data-disabled:opacity-50 aria-invalid:border-danger',
        focusRing,
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        keepMounted
        className="grid place-content-center data-unchecked:hidden [&>svg]:size-3.5 [&>svg]:stroke-3"
        render={(indicatorProps, state) => (
          <span {...indicatorProps}>{state.indeterminate ? <Minus aria-hidden /> : <Check aria-hidden />}</span>
        )}
      />
    </CheckboxPrimitive.Root>
  );
}

export function RadioGroup({ className, ...props }: RadioGroupPrimitive.Props) {
  return <RadioGroupPrimitive data-slot="radio-group" className={cn('flex flex-col gap-3', className)} {...props} />;
}

export function Radio({ className, ...props }: RadioPrimitive.Root.Props) {
  return (
    <RadioPrimitive.Root
      data-slot="radio"
      className={cn(
        'relative mt-0.5 flex size-[1.125rem] shrink-0 items-center justify-center rounded-full border border-line-field bg-surface transition-colors duration-(--motion-fast)',
        'after:absolute after:-inset-3 hover:border-fg-3 data-checked:border-brand data-checked:bg-brand',
        'data-disabled:cursor-not-allowed data-disabled:opacity-50',
        focusRing,
        className,
      )}
      {...props}
    >
      <RadioPrimitive.Indicator data-slot="radio-indicator" className="size-2 rounded-full bg-on-brand" />
    </RadioPrimitive.Root>
  );
}

/**
 * A choice card: a radio with a title and a line under it, the whole card is
 * the target. For a few weighty options (a pricing model, a sign-up policy).
 */
export function RadioCard({
  className,
  title,
  description,
  ...props
}: RadioPrimitive.Root.Props & { title: React.ReactNode; description?: React.ReactNode }) {
  return (
    <RadioPrimitive.Root
      data-slot="radio-card"
      nativeButton={false}
      render={<label />}
      className={cn(
        'group/radio-card flex cursor-pointer items-start gap-3 rounded-lg border border-line bg-surface p-4 text-start transition-colors duration-(--motion-fast)',
        'hover:border-line-strong data-checked:border-brand data-checked:bg-brand-soft/40 data-disabled:cursor-not-allowed data-disabled:opacity-50',
        'has-focus-visible:ring-2 has-focus-visible:ring-ring',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        className="mt-0.5 flex size-[1.125rem] shrink-0 items-center justify-center rounded-full border border-line-field bg-surface group-data-checked/radio-card:border-brand group-data-checked/radio-card:bg-brand"
      >
        <span className="size-2 rounded-full bg-on-brand opacity-0 group-data-checked/radio-card:opacity-100" />
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="text-base font-medium text-fg">{title}</span>
        {description ? <span className="text-sm text-fg-3">{description}</span> : null}
      </span>
    </RadioPrimitive.Root>
  );
}

export function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'group/switch relative inline-flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors duration-(--motion-base)',
        'after:absolute after:-inset-2 bg-line-field data-checked:bg-brand data-disabled:cursor-not-allowed data-disabled:opacity-50',
        focusRing,
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="block size-5 rounded-full bg-surface shadow-control transition-transform duration-(--motion-base) ease-out data-checked:translate-x-4 rtl:data-checked:-translate-x-4 dark:bg-fg dark:data-checked:bg-on-brand"
      />
    </SwitchPrimitive.Root>
  );
}
