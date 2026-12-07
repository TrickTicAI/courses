import { localeCodes, reviewable } from './locales.gen';
export { localeCodes, reviewable };
export type InterfaceLocale = (typeof localeCodes)[number];
export function isLocale(value: unknown): value is InterfaceLocale {
  return typeof value === 'string' && localeCodes.some((l) => l === value);
}
export function languageName(code: string, displayLocale: string) {
  return new Intl.DisplayNames([displayLocale], { type: 'language' }).of(code) ?? code;
}
export { directionFor as direction } from '../ui/src/lib/direction';
