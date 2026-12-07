'use client';

import * as React from 'react';
import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import { Check, ChevronRight } from 'lucide-react';
import { cn } from '../lib/utils';

/** A dropdown menu: arrow keys move, typing jumps, Escape closes, focus returns. */
export const DropdownMenu = MenuPrimitive.Root;
export const DropdownMenuTrigger = MenuPrimitive.Trigger;
export const DropdownMenuGroup = MenuPrimitive.Group;
export const DropdownMenuRadioGroup = MenuPrimitive.RadioGroup;
export const DropdownMenuSub = MenuPrimitive.SubmenuRoot;

const popup = cn(
  'max-h-(--available-height) min-w-48 origin-(--transform-origin) overflow-y-auto rounded-md border border-line-raised bg-raised p-1 text-fg shadow-float outline-none',
  'duration-(--motion-fast) data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
);

const item = cn(
  'relative flex min-h-9 cursor-default items-center gap-2 rounded-sm px-2.5 text-sm outline-none select-none',
  'data-highlighted:bg-surface-2 data-disabled:pointer-events-none data-disabled:opacity-50 pointer-coarse:min-h-11',
  '[&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-fg-3',
);

export function DropdownMenuContent({
  className,
  side = 'bottom',
  align = 'end',
  sideOffset = 6,
  ...props
}: MenuPrimitive.Popup.Props & Pick<MenuPrimitive.Positioner.Props, 'side' | 'align' | 'sideOffset'>) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner side={side} align={align} sideOffset={sideOffset} className="isolate z-50 outline-none">
        <MenuPrimitive.Popup data-slot="dropdown-menu-content" className={cn(popup, className)} {...props} />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

export function DropdownMenuItem({
  className,
  variant = 'default',
  ...props
}: MenuPrimitive.Item.Props & { variant?: 'default' | 'danger' }) {
  return (
    <MenuPrimitive.Item
      data-slot="dropdown-menu-item"
      className={cn(item, variant === 'danger' && 'text-danger [&_svg]:text-danger data-highlighted:bg-danger-soft', className)}
      {...props}
    />
  );
}

/** A menu item that navigates: a real link. Pass the app's Link as `render`. */
export function DropdownMenuLinkItem({ className, ...props }: MenuPrimitive.LinkItem.Props) {
  return <MenuPrimitive.LinkItem data-slot="dropdown-menu-link" className={cn(item, className)} {...props} />;
}

export function DropdownMenuRadioItem({ className, children, ...props }: MenuPrimitive.RadioItem.Props) {
  return (
    <MenuPrimitive.RadioItem data-slot="dropdown-menu-radio" className={cn(item, 'pe-8', className)} {...props}>
      {children}
      <MenuPrimitive.RadioItemIndicator className="absolute end-2.5 flex">
        <Check aria-hidden className="text-brand-text!" />
      </MenuPrimitive.RadioItemIndicator>
    </MenuPrimitive.RadioItem>
  );
}

export function DropdownMenuCheckboxItem({ className, children, ...props }: MenuPrimitive.CheckboxItem.Props) {
  return (
    <MenuPrimitive.CheckboxItem data-slot="dropdown-menu-checkbox" className={cn(item, 'pe-8', className)} {...props}>
      {children}
      <MenuPrimitive.CheckboxItemIndicator className="absolute end-2.5 flex">
        <Check aria-hidden className="text-brand-text!" />
      </MenuPrimitive.CheckboxItemIndicator>
    </MenuPrimitive.CheckboxItem>
  );
}

export function DropdownMenuLabel({ className, ...props }: MenuPrimitive.GroupLabel.Props) {
  return <MenuPrimitive.GroupLabel data-slot="dropdown-menu-label" className={cn('px-2.5 pt-2 pb-1 text-xs font-medium text-fg-3', className)} {...props} />;
}

export function DropdownMenuSeparator({ className, ...props }: MenuPrimitive.Separator.Props) {
  return <MenuPrimitive.Separator data-slot="dropdown-menu-separator" className={cn('-mx-1 my-1 h-px bg-line', className)} {...props} />;
}

export function DropdownMenuSubTrigger({ className, children, ...props }: MenuPrimitive.SubmenuTrigger.Props) {
  return (
    <MenuPrimitive.SubmenuTrigger data-slot="dropdown-menu-sub-trigger" className={cn(item, 'data-popup-open:bg-surface-2', className)} {...props}>
      {children}
      <ChevronRight aria-hidden className="icon-dir ms-auto" />
    </MenuPrimitive.SubmenuTrigger>
  );
}

export function DropdownMenuSubContent({ className, ...props }: MenuPrimitive.Popup.Props) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner side="inline-end" align="start" sideOffset={4} className="isolate z-50 outline-none">
        <MenuPrimitive.Popup data-slot="dropdown-menu-sub-content" className={cn(popup, className)} {...props} />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

export function DropdownMenuShortcut({ className, ...props }: React.ComponentProps<'span'>) {
  return <span className={cn('ms-auto text-xs text-fg-3', className)} {...props} />;
}
