'use client';

import * as React from 'react';
import { cn } from '../lib/utils';
import { useUiStrings } from '../lib/strings';
import { BrandMark, MenuSheet, NavLinks, NavList, SkipLink, type NavItem, type SchoolBrand } from './parts';

/* ---------- Public header and footer ---------- */

/**
 * The public site's header: the school's mark, its main links, and the
 * actions at the end (sign in, the one main button). On a phone the links
 * move into a menu sheet and the main button stays.
 */
export function PublicHeader({
  brand,
  links,
  nav,
  hideMenu,
  actions,
  menuActions,
  className,
}: {
  brand: SchoolBrand;
  links: NavItem[];
  /** Replaces the row of links on a computer (a signed-in learner's own places, decided in the browser). */
  nav?: React.ReactNode;
  /** Leave out the phone's menu button where the person has other navigation (bottom tabs). */
  hideMenu?: boolean;
  /** Shown at the end on every size: keep it to the one main button and the language switch. */
  actions?: React.ReactNode;
  /** Extra actions shown inside the phone's menu (sign in). */
  menuActions?: React.ReactNode;
  className?: string;
}) {
  const t = useUiStrings();
  return (
    <header
      data-slot="public-header"
      data-menu={!hideMenu}
      className={cn('group/public sticky top-0 z-40 h-15 border-b border-line bg-surface/90 backdrop-blur-md', className)}
    >
      <SkipLink />
      {/* The same width and gutters as the page's Container, so the school's mark and the page title share one edge. */}
      <div className="mx-auto flex h-full w-full max-w-page items-center gap-2 px-4 sm:gap-4 sm:px-10">
        <BrandMark brand={brand} />
        <nav aria-label={t.nav.main} className="hidden h-full min-w-0 flex-1 md:block">
          {nav ?? <NavLinks items={links} variant="underline" />}
        </nav>
        <div className="ms-auto flex shrink-0 items-center justify-end gap-1 sm:gap-2">{actions}</div>
        {hideMenu ? null : (
          <MenuSheet title={brand.name} side="end" className="-me-2 md:hidden">
            {(close) => (
              <div className="flex flex-col gap-6">
                <NavList groups={[{ items: links }]} onNavigate={close} />
                {menuActions ? <div className="flex flex-col gap-2 border-t border-line pt-5 *:w-full">{menuActions}</div> : null}
              </div>
            )}
          </MenuSheet>
        )}
      </div>
    </header>
  );
}

export interface FooterColumn {
  title: string;
  links: { label: string; href: string }[];
}

export function PublicFooter({
  brand,
  tagline,
  columns,
  bottom,
  className,
}: {
  brand: SchoolBrand;
  tagline?: React.ReactNode;
  columns: FooterColumn[];
  /** The last line: copyright, the language switch, "made with". */
  bottom?: React.ReactNode;
  className?: string;
}) {
  return (
    <footer data-slot="public-footer" className={cn('border-t border-line bg-surface px-4 py-6 sm:px-10', className)}>
      <div className="mx-auto flex max-w-page flex-col items-center gap-3 text-center">
        <BrandMark brand={brand} />
        {tagline ? <p className="max-w-prose text-sm text-fg-2">{tagline}</p> : null}
        <div className="flex flex-wrap justify-center gap-x-8 gap-y-3">
          {columns.map((column) => (
            <div key={column.title}>
              {columns.length > 1 ? <h2 className="mb-1 text-sm font-semibold text-fg">{column.title}</h2> : null}
              <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <a href={link.href} className="rounded-xs text-sm text-fg-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {bottom ? <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-fg-3">{bottom}</div> : null}
      </div>
    </footer>
  );
}

/* ---------- Signed-in learner ---------- */

/**
 * The learner's frame: a white product header with the school's mark, the
 * learner's places (the current one underlined), and at the end the header
 * actions (notifications) and the account menu; on a phone the places become
 * bottom tabs. The page stands on the plain canvas: course covers carry the
 * colour, so there is no background photo here.
 */
