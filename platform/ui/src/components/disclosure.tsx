'use client';

import * as React from 'react';
import { Tabs as TabsPrimitive } from '@base-ui/react/tabs';
import { Accordion as AccordionPrimitive } from '@base-ui/react/accordion';
import { ChevronDown } from 'lucide-react';
import { cn } from '../lib/utils';
import { SectionPicker, rowHidden, useTabsFit } from './section-picker';

/* ---------- Tabs: a switch between views is a segmented control ---------- */

export function Tabs({ className, ...props }: TabsPrimitive.Root.Props) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn('flex flex-col gap-5', className)} {...props} />;
}

/**
 * The tabs in a row. When they do not all fit whole (a phone, a long language), they become one
 * button with the current tab, opening a bottom sheet of all of them: a row never scrolls or clips. The row stays mounted, unseen, to keep
 * measuring and to keep each panel's label.
 */
export function TabsList({
  className,
  variant = 'capsule',
  children,
  ...props
}: TabsPrimitive.List.Props & { variant?: 'capsule' | 'line' }) {
  const box = React.useRef<HTMLDivElement>(null);
  const tablist = React.useRef<HTMLDivElement>(null);
  const tabs = React.Children.toArray(children).filter(React.isValidElement<{ children?: React.ReactNode }>);
  // Plain words from the tabs themselves, so the picker can be drawn on the server too.
  const initial = tabs.map((child) => (typeof child.props.children === 'string' ? child.props.children : ''));
  const [texts, setTexts] = React.useState<string[]>(initial);
  const [active, setActive] = React.useState(0);
  const fit = useTabsFit(box, tablist);
  React.useLayoutEffect(() => {
    const list = tablist.current;
    if (!list) return;
    const all = () => [...list.querySelectorAll<HTMLElement>('[role=tab]')];
    // A tab's parts (its name and a badge such as "Default") are joined with a separator.
    const text = (tab: HTMLElement) =>
      [...tab.childNodes].map((node) => node.textContent?.trim()).filter(Boolean).join(' · ');
    const read = () => {
      const found = all();
      setTexts(found.map(text));
      setActive(Math.max(0, found.findIndex((tab) => tab.getAttribute('aria-selected') === 'true')));
    };
    read();
    const selection = new MutationObserver(read);
    selection.observe(list, { subtree: true, attributes: true, attributeFilter: ['aria-selected'], childList: true, characterData: true });
    return () => selection.disconnect();
  }, []);
  const choose = (index: number) => box.current?.querySelectorAll<HTMLElement>('[role=tab]')[index]?.click();
  const sheet = fit === 'sheet' || fit === null;
  return (
    <div
      ref={box}
      className={cn('relative min-w-0', variant === 'line' && (fit === 'sheet' ? 'border-b border-line pb-3' : fit === null && 'max-sm:border-b max-sm:border-line max-sm:pb-3'))}
    >
      <TabsPrimitive.List
        ref={tablist}
        data-slot="tabs-list"
        data-variant={variant}
        aria-hidden={fit === 'sheet' || undefined}
        className={cn(
          'group/tabs-list relative flex max-w-full items-center overflow-hidden',
          variant === 'capsule' && 'w-fit gap-1 rounded-full bg-surface-2/80 p-1 ring-1 ring-line backdrop-blur-md',
          variant === 'line' && 'gap-5 border-b border-line',
          rowHidden(fit),
          className,
        )}
        {...props}
      >
        {children}
        {variant === 'line' ? (
          // Base UI measures --active-tab-left from the list's physical left edge in both directions,
          // so the indicator is anchored physically (a logical start would put it on the right in Hebrew
          // and then shift it the wrong way).
          <TabsPrimitive.Indicator className="absolute bottom-0 left-0 h-0.5 w-(--active-tab-width) translate-x-(--active-tab-left) rounded-full bg-brand transition-[translate,width] duration-(--motion-base) ease-out" />
        ) : null}
      </TabsPrimitive.List>
      {sheet ? (
        <div className={cn('flex', fit === null && 'sm:hidden')}>
          <SectionPicker
            label={props['aria-label'] ?? ''}
            onPick={choose}
            items={tabs.map((tab, i) => ({ label: tab.props.children, text: texts[i] ?? '', current: i === active }))}
          />
        </div>
      ) : null}
    </div>
  );
}

export function Tab({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tab"
      className={cn(
        'inline-flex shrink-0 items-center gap-2 font-medium whitespace-nowrap text-fg-2 transition-colors duration-(--motion-fast) outline-none select-none hover:text-fg',
        'focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 [&_svg]:size-4',
        'group-data-[variant=capsule]/tabs-list:h-8 group-data-[variant=capsule]/tabs-list:rounded-full group-data-[variant=capsule]/tabs-list:px-3 group-data-[variant=capsule]/tabs-list:font-semibold group-data-[variant=capsule]/tabs-list:text-sm',
        'group-data-[variant=capsule]/tabs-list:data-active:bg-surface group-data-[variant=capsule]/tabs-list:data-active:text-fg group-data-[variant=capsule]/tabs-list:data-active:shadow-control',
        'group-data-[variant=line]/tabs-list:h-10 group-data-[variant=line]/tabs-list:text-base group-data-[variant=line]/tabs-list:data-active:text-fg',
        className,
      )}
      {...props}
    />
  );
}

export function TabsPanel({ className, ...props }: TabsPrimitive.Panel.Props) {
  return <TabsPrimitive.Panel data-slot="tabs-panel" className={cn('outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm', className)} {...props} />;
}

/* ---------- Accordion ---------- */

export function Accordion({ className, ...props }: AccordionPrimitive.Root.Props) {
  return <AccordionPrimitive.Root data-slot="accordion" className={cn('flex flex-col', className)} {...props} />;
}

export function AccordionItem({ className, ...props }: AccordionPrimitive.Item.Props) {
  return <AccordionPrimitive.Item data-slot="accordion-item" className={cn('border-b border-line last:border-b-0', className)} {...props} />;
}

export function AccordionTrigger({
  className,
  children,
  meta,
  ...props
}: AccordionPrimitive.Trigger.Props & { meta?: React.ReactNode }) {
  return (
    <AccordionPrimitive.Header className="flex">
      <AccordionPrimitive.Trigger
        data-slot="accordion-trigger"
        className={cn(
          'group/acc flex flex-1 items-center gap-3 py-4 text-start text-base font-medium text-fg outline-none',
          'focus-visible:ring-2 focus-visible:ring-ring rounded-sm hover:text-brand-text',
          className,
        )}
        {...props}
      >
        <span className="flex-1">{children}</span>
        {meta ? <span className="text-sm font-normal text-fg-3">{meta}</span> : null}
        <ChevronDown aria-hidden className="size-4 shrink-0 text-fg-3 transition-transform duration-(--motion-base) group-data-panel-open/acc:rotate-180" />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
}

export function AccordionPanel({ className, children, ...props }: AccordionPrimitive.Panel.Props) {
  return (
    <AccordionPrimitive.Panel
      data-slot="accordion-panel"
      className="h-(--accordion-panel-height) overflow-hidden transition-[height] duration-(--motion-base) ease-out data-ending-style:h-0 data-starting-style:h-0"
      {...props}
    >
      <div className={cn('pb-4 text-base text-fg-2', className)}>{children}</div>
    </AccordionPrimitive.Panel>
  );
}
