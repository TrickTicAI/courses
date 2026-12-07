'use client';

import * as React from 'react';
import { useLinkElement } from '../lib/link';
import { DropdownMenu, DropdownMenuContent, DropdownMenuLinkItem, DropdownMenuTrigger } from '../components/menu';
import type { NavItem } from './parts';

/** The account's places as one dropdown on a phone; loaded on the first press of its trigger. */
export function AccountPlacesDropdown({
  label,
  places,
  current,
  Trigger,
  defaultOpen,
}: {
  label: string;
  places: NavItem[];
  current: NavItem;
  Trigger: React.ComponentType<React.ComponentProps<'button'> & { label: string; current: NavItem }>;
  defaultOpen?: boolean;
}) {
  const linkTo = useLinkElement();
  return (
    <DropdownMenu defaultOpen={defaultOpen}>
      <DropdownMenuTrigger render={<Trigger label={label} current={current} />} />
      <DropdownMenuContent align="start" className="w-(--anchor-width)">
        {places.map((item) => (
          <DropdownMenuLinkItem
            key={item.href}
            render={linkTo(item.href)}
            aria-current={item.current ? 'page' : undefined}
            className="aria-[current=page]:font-medium aria-[current=page]:text-on-brand-soft"
          >
            {item.icon}
            {item.label}
          </DropdownMenuLinkItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
