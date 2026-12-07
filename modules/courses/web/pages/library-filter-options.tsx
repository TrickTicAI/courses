'use client';

import Link from 'next/link';
import { Check } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuLinkItem, DropdownMenuTrigger } from '@platform/ui';

import { FilterTrigger, type FilterProps } from './library-filter';

export function LibraryFilterOptions({ label, options, selected }: FilterProps) {
  return (
    <DropdownMenu defaultOpen>
      <DropdownMenuTrigger render={<FilterTrigger label={label} options={options} selected={selected} />}>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-(--anchor-width)">
        {options.map((option) => (
          <DropdownMenuLinkItem
            key={option.value}
            closeOnClick
            render={<Link href={option.href} aria-current={option.value === selected ? 'page' : undefined} />}
          >
            {option.value === selected ? <Check aria-hidden /> : <span aria-hidden className="size-4" />}
            <span className="flex-1">{option.label}</span>
            <span aria-hidden className="num text-sm text-fg-3">
              {option.count}
            </span>
          </DropdownMenuLinkItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
