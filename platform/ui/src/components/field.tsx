'use client';

import * as React from 'react';
import { Field as FieldPrimitive } from '@base-ui/react/field';
import { Fieldset as FieldsetPrimitive } from '@base-ui/react/fieldset';
import { Form as FormPrimitive } from '@base-ui/react/form';
import { CircleAlert } from 'lucide-react';
import { cn } from '../lib/utils';

/**
 * A field: label, control, one optional hint line and an error. Base UI wires
 * the label, the hint and the error to the control for screen readers.
 */
export function Field({ className, ...props }: FieldPrimitive.Root.Props) {
  return <FieldPrimitive.Root data-slot="field" className={cn('group/field flex flex-col gap-1.5', className)} {...props} />;
}

export function FieldLabel({
  className,
  optional,
  ...props
}: FieldPrimitive.Label.Props & { optional?: React.ReactNode }) {
  return (
    <FieldPrimitive.Label
      data-slot="field-label"
      className={cn('flex items-baseline gap-2 text-sm font-medium text-fg group-data-disabled/field:opacity-60', className)}
      {...props}
    >
      {props.children}
      {optional ? <span className="text-xs font-normal text-fg-3">{optional}</span> : null}
    </FieldPrimitive.Label>
  );
}

export function FieldDescription({ className, ...props }: FieldPrimitive.Description.Props) {
  return <FieldPrimitive.Description data-slot="field-description" className={cn('text-sm text-fg-3', className)} {...props} />;
}

export function FieldError({ className, children, ...props }: FieldPrimitive.Error.Props) {
  return (
    <FieldPrimitive.Error
      data-slot="field-error"
      className={cn('flex items-center gap-1.5 text-sm text-danger [&_svg]:size-3.5', className)}
      {...props}
    >
      <CircleAlert aria-hidden />
      <span>{children}</span>
    </FieldPrimitive.Error>
  );
}

/** A checkbox, radio or switch with its label beside it. */
export function FieldInline({ className, ...props }: FieldPrimitive.Root.Props) {
  return (
    <FieldPrimitive.Root
      data-slot="field-inline"
      className={cn('group/field flex items-start gap-3 [&>[data-slot=field-label]]:font-normal', className)}
      {...props}
    />
  );
}

/** A titled group of fields (a <fieldset> with its <legend>). */
export function Fieldset({ className, ...props }: FieldsetPrimitive.Root.Props) {
  return <FieldsetPrimitive.Root data-slot="fieldset" className={cn('flex flex-col gap-4', className)} {...props} />;
}

export function FieldsetLegend({ className, ...props }: FieldsetPrimitive.Legend.Props) {
  return <FieldsetPrimitive.Legend data-slot="fieldset-legend" className={cn('text-base font-semibold text-fg', className)} {...props} />;
}

/** The form element; validation and errors flow through Base UI's Form. */
export function Form({ className, ...props }: FormPrimitive.Props) {
  return <FormPrimitive data-slot="form" className={cn('flex flex-col gap-8', className)} {...props} />;
}

/**
 * A form section: its title and one line on the start side, its fields on the
 * end side on a computer; stacked on a phone.
 */
export function FormSection({
  title,
  description,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<'section'>, 'title'> & { title: React.ReactNode; description?: React.ReactNode }) {
  const id = React.useId();
  return (
    <section
      aria-labelledby={id}
      data-slot="form-section"
      className={cn('@container grid gap-4 border-t border-line pt-6 first:border-t-0 first:pt-0 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:gap-10', className)}
      {...props}
    >
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-base font-semibold text-fg">
          {title}
        </h2>
        {description ? <p className="text-sm text-fg-3">{description}</p> : null}
      </div>
      <div className="flex min-w-0 flex-col gap-5">{children}</div>
    </section>
  );
}

/** Fields side by side when there is room, stacked when there is not. */
export function FormRow({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="form-row" className={cn('grid gap-5 sm:grid-cols-2', className)} {...props} />;
}

/** The form's buttons: at the line's end on a computer (main action last), stacked full width on a phone with the main action on top. */
export function FormActions({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="form-actions"
      className={cn('flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:justify-end sm:gap-2 max-sm:*:w-full', className)}
      {...props}
    />
  );
}
