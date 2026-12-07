import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/** tailwind-merge that knows the design system's own token names. */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['micro', 'meta', 'card-title', 'metric', 'xs', 'sm', 'base', 'md', 'lg', 'xl', '2xl', '3xl'],
      color: [
        'raised', 'owner-rail', 'canvas', 'surface', 'surface-2', 'surface-3', 'glass', 'scrim', 'media', 'on-media', 'line', 'line-strong',
        'fg', 'fg-2', 'fg-3', 'brand', 'brand-hover', 'brand-press', 'on-brand', 'brand-text',
        'brand-soft', 'on-brand-soft', 'brand-wash', 'ring', 'success', 'success-soft', 'warning',
        'warning-soft', 'danger', 'danger-soft', 'danger-fill', 'on-danger', 'info', 'info-soft',
        'chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-muted',
        'background', 'foreground', 'card', 'card-foreground', 'popover', 'popover-foreground',
        'primary', 'primary-foreground', 'secondary', 'secondary-foreground', 'muted',
        'muted-foreground', 'accent', 'accent-foreground', 'destructive', 'border', 'input',
      ],
      radius: ['xs', 'sm', 'md', 'lg', 'xl', '2xl'],
      shadow: ['card', 'float', 'overlay', 'control', 'glow'],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Format a byte count for people: "2.4 MB". */
export function formatBytes(bytes: number, locale = 'en'): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: n < 10 && i > 0 ? 1 : 0 }).format(n)} ${units[i]}`;
}
