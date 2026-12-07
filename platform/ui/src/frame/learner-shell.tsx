'use client';

import * as React from 'react';
import { cn } from '../lib/utils';
import { useUiStrings } from '../lib/strings';
import { BrandMark, NavLinks, SkipLink, TabBar, type NavItem, type SchoolBrand } from './parts';

export function LearnerShell({
  brand,
  places,
  account,
  headerActions,
  footer,
  children,
  className,
}: {
  brand: SchoolBrand;
  places: NavItem[];
  /** The avatar menu (a DropdownMenu). */
  account: React.ReactNode;
  headerActions?: React.ReactNode;
  /** One quiet line at the end of every page: the copyright and the legal pages. */
  footer?: { note: React.ReactNode; links: { label: string; href: string }[] };
  children: React.ReactNode;
  className?: string;
}) {
  const t = useUiStrings();
  return (
    <div data-slot="learner-shell" className={cn('flex min-h-dvh flex-col bg-canvas pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom))] md:pb-0', className)}>
      <header className="sticky top-0 z-40 h-15 border-b border-line bg-surface/90 backdrop-blur-md">
        <SkipLink />
        <div className="mx-auto flex h-full w-full max-w-page items-center gap-4 px-4 sm:px-10">
          {/* The school's name never gives way to the places: they lose their icons first (under xl), then fold into More. */}
          <BrandMark brand={brand} className="max-w-64 shrink-0" />
          <nav aria-label={t.nav.main} className="hidden h-full min-w-0 flex-1 md:block">
            <NavLinks items={places} variant="underline" className="max-xl:[&_svg:not(.lucide-chevron-down)]:hidden" />
          </nav>
          <div className="ms-auto flex shrink-0 items-center justify-end gap-1 sm:gap-2">
            {headerActions}
            {account}
          </div>
        </div>
      </header>
      {/* The first content wrapper can be either a PageBar or a Container. Give both the same header inset. */}
      <main id="main" tabIndex={-1} className="flex-1 outline-none [&>:first-child:is([data-slot=page-bar],[data-slot=container])]:pt-4 sm:[&>:first-child:is([data-slot=page-bar],[data-slot=container])]:pt-6">
        {children}
      </main>
      {footer ? (
        <footer className="border-t border-line bg-surface">
          <div className="mx-auto flex w-full max-w-page flex-wrap items-center justify-center gap-x-5 gap-y-2 px-4 py-4 text-sm text-fg-3 sm:px-10">
            <span>{footer.note}</span>
            <ul className="flex flex-wrap gap-x-5 gap-y-1">
              {footer.links.map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="rounded-xs outline-none hover:text-fg hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </footer>
      ) : null}
      <TabBar items={places} label={t.nav.main} />
    </div>
  );
}

/* ---------- Admin ---------- */

// Shared colour roles let the school mark and account controls inherit the dark navigation.
