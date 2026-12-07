'use client';

import * as React from 'react';
import { Input as InputPrimitive } from '@base-ui/react/input';
import { Field as FieldPrimitive } from '@base-ui/react/field';
import { cn } from '../lib/utils';

export const fieldControl = [
  'w-full min-w-0 rounded-md border border-line-field bg-field text-fg',
  'placeholder:text-fg-3 transition-[border-color,box-shadow] duration-(--motion-fast) outline-none',
  'hover:border-fg-3 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25',
  'disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-60',
  'aria-invalid:border-danger aria-invalid:focus-visible:ring-danger/20 data-invalid:border-danger',
].join(' ');

/**
 * A field that reads as the document it edits (a lesson's title and text in a
 * writing surface): no box until pointed at or focused, then a quiet fill and
 * the focus ring. Use it only where the surface around it says "this is editable".
 */
export const bareControl = [
  'w-full min-w-0 rounded-sm border border-transparent bg-transparent text-fg',
  'placeholder:text-fg-3 transition-[background-color,border-color,box-shadow] duration-(--motion-fast) outline-none',
  'hover:bg-surface-2 focus-visible:border-ring focus-visible:bg-surface focus-visible:ring-3 focus-visible:ring-ring/20',
  'aria-invalid:border-danger data-invalid:border-danger',
].join(' ');

export interface InputProps extends Omit<React.ComponentProps<'input'>, 'size'> {
  size?: 'sm' | 'md';
  /** `bare`: the writing surface's field (see bareControl). */
  appearance?: 'boxed' | 'bare';
}

export function Input({ className, size = 'md', type = 'text', appearance = 'boxed', ...props }: InputProps) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        appearance === 'bare' ? bareControl : fieldControl,
        appearance === 'bare' ? 'px-2' : size === 'sm' ? 'h-8 rounded-sm px-2.5 text-sm' : 'h-9 px-3 text-base pointer-coarse:min-h-11',
        'file:me-3 file:border-0 file:bg-transparent file:text-sm file:font-medium',
        className,
      )}
      {...(props as React.ComponentProps<typeof InputPrimitive>)}
    />
  );
}

/**
 * A multi-line field; inside <Field> it is labelled and described automatically.
 * `bare` grows with its text and reads as the paragraph it edits.
 */
export function Textarea({ className, rows = 4, appearance = 'boxed', ...props }: React.ComponentProps<'textarea'> & { appearance?: 'boxed' | 'bare' }) {
  return (
    <FieldPrimitive.Control
      data-slot="textarea"
      render={<textarea rows={rows} />}
      className={cn(
        appearance === 'bare'
          ? [bareControl, 'field-sizing-content resize-none px-2 py-1 text-md leading-relaxed']
          : [fieldControl, 'min-h-24 px-3 py-2 text-base leading-relaxed'],
        className,
      )}
      {...(props as unknown as React.ComponentProps<typeof FieldPrimitive.Control>)}
    />
  );
}
