'use client';

import * as React from 'react';
import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { useRender } from '@base-ui/react/use-render';
import { mergeProps } from '@base-ui/react/merge-props';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/utils';

/**
 * One button for the whole product. `primary` is the single main action in a
 * region: the filled action. Everything else is `secondary` (a raised
 * control), `ghost` (a hairline, no fill) or `plain` (toolbar icons).
 */
export const buttonVariants = cva(
  [
    'group/button relative inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap select-none',
    'transition-[background-color,box-shadow,color,translate] duration-(--motion-fast) ease-out outline-none',
    'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface',
    'active:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50',
    '[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*=size-])]:size-4',
  ],
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground shadow-control hover:bg-primary-hover active:bg-primary-press',
        secondary:
          'bg-surface text-fg shadow-control hover:bg-surface-2 aria-expanded:bg-surface-2',
        ghost: 'text-fg ring-1 ring-line ring-inset hover:bg-surface-2 aria-expanded:bg-surface-2',
        plain: 'text-fg-2 hover:bg-surface-2 hover:text-fg aria-expanded:bg-surface-2 aria-expanded:text-fg',
        /** On a brand-coloured or photo surface: a solid light pill. */
        inverse: 'bg-surface text-fg shadow-control hover:bg-surface-2',
        danger: 'bg-danger-fill text-on-danger shadow-control hover:bg-[color-mix(in_oklab,var(--danger-fill),black_12%)]',
        'danger-ghost': 'text-danger ring-1 ring-line ring-inset hover:bg-danger-soft',
        link: 'h-auto rounded-xs px-0 text-brand-text underline decoration-1 underline-offset-4 hover:decoration-2',
      },
      // A main action's 3D picture sits inside the pill's normal padding, so both ends of the
      // pill look the same; it stands in for the leading line icon (see withArt).
      size: {
        sm: 'h-8 rounded-sm px-3 text-sm pointer-coarse:min-h-11 [&>[data-slot=button-art]]:size-5 pointer-coarse:[&>[data-slot=button-art]]:size-7',
        md: 'h-9 px-4 text-sm pointer-coarse:min-h-11 [&>[data-slot=button-art]]:size-6 pointer-coarse:[&>[data-slot=button-art]]:size-7',
        lg: 'h-11 px-5 text-base [&>[data-slot=button-art]]:size-7',
        'icon-sm': 'size-8 rounded-sm pointer-coarse:size-11',
        icon: 'size-10',
      },
      block: { true: 'w-full' },
    },
    compoundVariants: [{ variant: 'link', className: 'h-auto px-0' }],
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

export type ButtonVariantProps = VariantProps<typeof buttonVariants>;

interface ArtProps {
  /** A 3D picture shown bare at the button's end (main actions only). */
  art?: string;
}

/** With a 3D picture the pill's line icons are dropped, so it carries one picture, not two. */
const withArt = '[&>svg]:hidden';

function Art({ src }: { src: string }) {
  return <img data-slot="button-art" src={src} alt="" aria-hidden className="shrink-0 object-contain" />;
}

export interface ButtonProps extends ButtonPrimitive.Props, ButtonVariantProps, ArtProps {}

export function Button({ className, variant, size, block, art, children, ...props }: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-variant={variant ?? 'secondary'}
      className={cn(buttonVariants({ variant, size, block }), art && withArt, className)}
      {...props}
    >
      {children}
      {art ? <Art src={art} /> : null}
    </ButtonPrimitive>
  );
}

export interface LinkButtonProps extends useRender.ComponentProps<'a'>, ButtonVariantProps, ArtProps {}

/**
 * A link that looks like a button: a real <a>, never a link wrapped around a
 * button. Pass the app's localized Link as `render` (next-intl's Link).
 */
export function LinkButton({ className, variant, size, block, art, render, children, ...props }: LinkButtonProps) {
  return useRender({
    defaultTagName: 'a',
    render,
    props: mergeProps<'a'>(
      {
        className: cn(buttonVariants({ variant, size, block }), art && withArt, className),
        children: (
          <>
            {children}
            {art ? <Art src={art} /> : null}
          </>
        ),
      },
      { 'data-slot': 'link-button', 'data-variant': variant ?? 'secondary', ...props } as React.ComponentProps<'a'>,
    ),
  });
}

/** Related actions sharing one capsule, split by hairlines. */
export function ButtonGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      role="group"
      data-slot="button-group"
      className={cn(
        'inline-flex items-stretch rounded-md bg-surface ring-1 ring-line-strong ring-inset',
        '*:data-[slot=button]:rounded-none *:data-[slot=button]:ring-0 *:data-[slot=button]:shadow-none *:data-[slot=button]:bg-transparent *:data-[slot=button]:hover:bg-surface-2',
        '*:first:rounded-s-md *:last:rounded-e-md [&>*+*]:border-s [&>*+*]:border-line',
        className,
      )}
      {...props}
    />
  );
}
