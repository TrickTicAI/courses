import { notFound } from 'next/navigation';
import { isLocale } from './locales';
export function localeOf(value: string) {
  return isLocale(value) ? value : notFound();
}
