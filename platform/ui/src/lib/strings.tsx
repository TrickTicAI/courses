'use client';

import * as React from 'react';
import en from '../messages/en.json';
import he from '../messages/he.json';

export type UiStrings = typeof en;

const BUILT_IN: Record<string, UiStrings> = { en, he };

/** The design system's own words (close, next, …) for a locale. */
export function uiStringsFor(locale: string): UiStrings {
  return BUILT_IN[locale.split('-')[0]!] ?? en;
}

export const UiStringsContext = React.createContext<UiStrings>(en);

export function useUiStrings(): UiStrings {
  return React.useContext(UiStringsContext);
}

/** Fill `{name}` placeholders. */
export function format(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));
}
