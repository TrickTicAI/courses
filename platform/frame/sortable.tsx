'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { GripVertical } from 'lucide-react';
import { cn } from '@platform/ui';

export function move<T>(list: T[], from: number, to: number): T[] {
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

/**
 * A vertical list reordered by dragging its handles, with the keyboard
 * (space to lift, arrows to move, space to drop) and spoken announcements in
 * the page's language. `onMove` receives the old and new index.
 */
export function SortableList({
  ids,
  onMove,
  children,
  label,
}: {
  ids: string[];
  onMove: (from: number, to: number) => void;
  children: React.ReactNode;
  label: (id: string) => string;
}) {
  const t = useTranslations('courses.sortable');
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const position = (id: string | number) => ids.indexOf(String(id)) + 1;
  // A stable id keeps the handles' aria-describedby the same on the server and in the browser.
  const id = React.useId();
  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{
        screenReaderInstructions: { draggable: t('instructions') },
        announcements: {
          onDragStart: ({ active }) => t('picked', { item: label(String(active.id)), position: position(active.id) }),
          onDragOver: ({ active, over }) => (over ? t('over', { item: label(String(active.id)), position: position(over.id) }) : undefined),
          onDragEnd: ({ active, over }) => (over ? t('dropped', { item: label(String(active.id)), position: position(over.id) }) : undefined),
          onDragCancel: ({ active }) => t('cancelled', { item: label(String(active.id)) }),
        },
      }}
      onDragEnd={({ active, over }: DragEndEvent) => {
        if (!over || active.id === over.id) return;
        const from = ids.indexOf(String(active.id));
        const to = ids.indexOf(String(over.id));
        if (from >= 0 && to >= 0) onMove(from, to);
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}

/** One row of a SortableList; `handle` is the drag grip to place inside it. */
export function SortableRow({
  id,
  label,
  className,
  children,
  as = 'li',
}: {
  id: string;
  label: string;
  className?: string;
  children: (handle: React.ReactNode) => React.ReactNode;
  as?: 'li' | 'div';
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const handle = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      {...listeners}
      aria-label={label}
      className="flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-fg-3 outline-none hover:bg-surface-2 hover:text-fg focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing pointer-coarse:size-11"
    >
      <GripVertical aria-hidden className="size-4" />
    </button>
  );
  const Tag = as;
  return (
    <Tag
      ref={setNodeRef}
      style={{
        transform: transform ? `translate3d(${Math.round(transform.x)}px, ${Math.round(transform.y)}px, 0)` : undefined,
        transition,
      }}
      className={cn('relative', isDragging && 'z-10 opacity-90 shadow-float', className)}
    >
      {children(handle)}
    </Tag>
  );
}
