import * as React from 'react';
import { HardDrive, Mail } from 'lucide-react';
import { cn } from '../lib/utils';

/* ---------- Service marks: the outside services a school connects ---------- */

export type ServiceName = 'stripe' | 'grow' | 'google' | 'bunny' | 'mux' | 'cloudflare' | 's3' | 'smtp' | 'local';

/**
 * The services' own colours: the one palette outside the theme tokens. A service's mark is its
 * identity, so it keeps its brand colour in both themes; each tile pairs the colour with a glyph
 * colour that reads on it. Sources: simple-icons (CC0) marks and brand hexes for Stripe, Google,
 * Cloudflare and bunny.net (its orange bunny on white, as bunny.net shows it); Grow (formerly
 * Meshulam) has no public mark, so it is a green monogram. Amazon S3 and Mux have no simple mark we
 * may draw faithfully, so they are their names as a plain wordmark on a neutral tile rather than an
 * imitation. SMTP and the school's own disk are neutral too (token colours).
 */
const BRAND = {
  stripe: { name: 'Stripe', tile: '#635BFF', glyph: '#FFFFFF' },
  grow: { name: 'Grow', tile: '#12A16B', glyph: '#FFFFFF' },
  google: { name: 'Google', tile: '#FFFFFF', glyph: '#4285F4' },
  bunny: { name: 'bunny.net', tile: '#FFFFFF', glyph: '#FFAA49' },
  mux: { name: 'Mux', tile: null, glyph: null },
  cloudflare: { name: 'Cloudflare', tile: '#F38020', glyph: '#FFFFFF' },
  s3: { name: 'Amazon S3', tile: null, glyph: null },
  smtp: { name: 'SMTP', tile: null, glyph: null },
  local: { name: 'Local disk', tile: null, glyph: null },
} as const satisfies Record<ServiceName, { name: string; tile: string | null; glyph: string | null }>;

/** simple-icons paths (CC0-1.0), 24×24. */
const PATHS: Partial<Record<ServiceName, string>> = {
  stripe:
    'M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z',
  google:
    'M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z',
  cloudflare:
    'M16.5088 16.8447c.1475-.5068.0908-.9707-.1553-1.3154-.2246-.3164-.6045-.499-1.0615-.5205l-8.6592-.1123a.1559.1559 0 0 1-.1333-.0713c-.0283-.042-.0351-.0986-.021-.1553.0278-.084.1123-.1484.2036-.1562l8.7359-.1123c1.0351-.0489 2.1601-.8868 2.5537-1.9136l.499-1.3013c.0215-.0561.0293-.1128.0147-.168-.5625-2.5463-2.835-4.4453-5.5499-4.4453-2.5039 0-4.6284 1.6177-5.3876 3.8614-.4927-.3658-1.1187-.5625-1.794-.499-1.2026.119-2.1665 1.083-2.2861 2.2856-.0283.31-.0069.6128.0635.894C1.5683 13.171 0 14.7754 0 16.752c0 .1748.0142.3515.0352.5273.0141.083.0844.1475.1689.1475h15.9814c.0909 0 .1758-.0645.2032-.1553l.12-.4268zm2.7568-5.5634c-.0771 0-.1611 0-.2383.0112-.0566 0-.1054.0415-.127.0976l-.3378 1.1744c-.1475.5068-.0918.9707.1543 1.3164.2256.3164.6055.498 1.0625.5195l1.8437.1133c.0557 0 .1055.0263.1329.0703.0283.043.0351.1074.0214.1562-.0283.084-.1132.1485-.204.1553l-1.921.1123c-1.041.0488-2.1582.8867-2.5527 1.914l-.1406.3585c-.0283.0713.0215.1416.0986.1416h6.5977c.0771 0 .1474-.0489.169-.126.1122-.4082.1757-.837.1757-1.2803 0-2.6025-2.125-4.727-4.7344-4.727',
  bunny:
    'm12.978 3.828 5.642 3.104L13.436 0c-.86 1.126-1.033 2.59-.459 3.828ZM10.398 15.03c.688 0 1.262.563 1.262 1.294 0 .676-.574 1.239-1.32 1.239-.688 0-1.261-.563-1.261-1.239.057-.675.63-1.294 1.32-1.294ZM6.497 1.033l15.832 8.444c.402.169.516.62.344 1.013a.512.512 0 0 1-.344.338 10.919 10.919 0 0 1-3.9 1.463l-3.328 6.643s-1.032 2.308-3.9 1.407c1.204-1.182 2.638-2.252 2.638-4.053 0-1.914-1.549-3.434-3.499-3.434-1.95 0-3.5 1.52-3.5 3.434 0 2.364 2.41 3.378 3.73 5.01.573.844.516 1.97-.173 2.702-1.606-1.576-4.76-4.278-6.08-6.023a5.55 5.55 0 0 1-1.147-3.096c.114-2.477 1.835-4.616 4.244-5.348.746-.225 1.492-.281 2.238-.281 1.032.056 2.065.394 2.983.9 1.434.789 2.065.62 3.04-.225.573-.45 1.204-1.97.23-2.308a6.096 6.096 0 0 0-.976-.225C13.152 7.056 9.994 6.72 8.847 6.1 7.01 5.087 5.749 3.003 6.497 1.034ZM2.46 8.656c.631 0 1.21.516 1.21 1.187v1.186H2.46c-.631 0-1.21-.516-1.21-1.186 0-.62.526-1.187 1.21-1.187Z',
};

/** A short wordmark for services without a simple mark we may draw: a clean name, never a lookalike. */
const MONOGRAM: Partial<Record<ServiceName, string>> = { grow: 'G', mux: 'mux', s3: 'S3' };

const TILE = { sm: 'size-7 rounded-sm', md: 'size-9 rounded-md', lg: 'size-11 rounded-md' } as const;
const GLYPH = { sm: 'size-4', md: 'size-5', lg: 'size-6' } as const;
const WORD = { sm: 'text-xs', md: 'text-sm', lg: 'text-base' } as const;

/** The service's display name (a brand name, not translated). */
export function serviceName(service: ServiceName) {
  return BRAND[service].name;
}

/**
 * A service's mark on a rounded tile in its brand colour, the same in light and dark: Stripe,
 * Grow, Google, bunny.net, Mux, Cloudflare, Amazon S3, an SMTP server or the school's own disk.
 * It is an image named for the service; beside the service's written name pass `decorative`.
 * `withName` writes the name after the tile.
 */
export function ServiceMark({
  service,
  size = 'md',
  withName,
  name,
  decorative,
  className,
}: {
  service: ServiceName;
  size?: 'sm' | 'md' | 'lg';
  /** Write the service's name after the tile. */
  withName?: boolean;
  /** The name to show and announce, when the page words it (a localized "This server"). */
  name?: string;
  /** Beside its written name: hidden from screen readers. */
  decorative?: boolean;
  className?: string;
}) {
  const brand = BRAND[service];
  const label = name ?? brand.name;
  const path = PATHS[service];
  const monogram = MONOGRAM[service];
  const tile = (
    <span
      data-slot="service-mark"
      data-service={service}
      role={decorative || withName ? undefined : 'img'}
      aria-label={decorative || withName ? undefined : label}
      aria-hidden={decorative || withName ? true : undefined}
      // A brand tile keeps its colour in both themes; a light tile (Google, bunny.net) gets a hairline so it
      // does not melt into a white card; the neutral ones use theme tokens.
      style={brand.tile ? { backgroundColor: brand.tile, color: brand.glyph } : undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden select-none',
        TILE[size],
        brand.tile ? 'ring-1 ring-line ring-inset dark:ring-line-strong' : 'bg-surface-2 text-fg-2 ring-1 ring-line ring-inset',
        !withName && className,
      )}
    >
      {path ? (
        <svg viewBox="0 0 24 24" aria-hidden focusable="false" className={GLYPH[size]} fill="currentColor">
          <path d={path} />
        </svg>
      ) : monogram ? (
        <span
          aria-hidden
          className={cn('leading-none font-bold tracking-tight', !brand.tile && 'text-fg', monogram.length > 1 ? WORD[size] : size === 'sm' ? 'text-sm' : size === 'md' ? 'text-lg' : 'text-xl')}
        >
          {monogram}
        </span>
      ) : service === 'smtp' ? (
        <Mail aria-hidden className={GLYPH[size]} />
      ) : (
        <HardDrive aria-hidden className={GLYPH[size]} />
      )}
    </span>
  );
  if (!withName) return tile;
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2', className)}>
      {tile}
      <span className={cn('truncate font-medium text-fg', WORD[size === 'lg' ? 'lg' : 'md'])}>{label}</span>
    </span>
  );
}
