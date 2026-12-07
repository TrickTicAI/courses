'use client';
import { forwardRef, useState, type ComponentProps } from 'react';
import { ChevronDown } from 'lucide-react';
import { Button } from '@platform/ui';
type Option = { value: string; label: string; count: number; href: string };

export type FilterProps = { label: string; options: Option[]; selected: string };
export const FilterTrigger = forwardRef<HTMLButtonElement, FilterProps & ComponentProps<typeof Button>>(
  function FilterTrigger({ label, options, selected, ...props }, ref) {
    const current = options.find(option => option.value === selected) ?? options[0]!;
    return <Button {...props} ref={ref} variant="secondary" className="w-full justify-between">
        {/* The name is the visible text with what it filters in front: "Filter by progress: All 5". */}
        <span className="flex items-center gap-2">
          <span className="sr-only">{label}: </span>
          {current.label}
          <span className="num rounded-full bg-surface-2 px-2 text-xs font-medium text-fg-2">{current.count}</span>
        </span>
        <ChevronDown aria-hidden />
    </Button>;
  },
);

export function LibraryFilterMenu(props: FilterProps) {
  const [Menu, setMenu] = useState<typeof import('./library-filter-options').LibraryFilterOptions>();
  if (Menu) return <Menu {...props} />;
  return <FilterTrigger {...props} aria-haspopup="menu" aria-expanded={false} onClick={async () => {
    const { LibraryFilterOptions } = await import('./library-filter-options');
    setMenu(() => LibraryFilterOptions);
  }} />;
}
