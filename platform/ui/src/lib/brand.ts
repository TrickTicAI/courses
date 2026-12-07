/**
 * Brand colour engine.
 *
 * An installation picks one brand colour. Everything else the interface needs
 * from it (the main button's fill, hover and press shades, the text drawn on
 * it, a link colour, a soft tint for selections and the focus ring) is derived
 * here, separately for the light and the dark theme, with WCAG AA contrast
 * guaranteed against the theme's surfaces.
 *
 * Pure functions with no DOM or React dependency, so they run on the server
 * (the root layout renders <BrandStyle>) and in tests.
 */

export type Mode = 'light' | 'dark';

export interface BrandTokens {
  /** Fill of the main button and other solid brand surfaces. */
  brand: string;
  brandHover: string;
  brandPress: string;
  /** Text and icons drawn on `brand`, `brandHover` and `brandPress`. */
  onBrand: string;
  /** Brand-coloured text on the theme's surfaces: links, selected labels. */
  brandText: string;
  /** A quiet brand tint behind a selected chip, row or step. */
  brandSoft: string;
  /** Text on `brandSoft`. */
  onBrandSoft: string;
  /** The focus ring; at least 3:1 against every surface. */
  ring: string;
}

/** The surfaces brand colours must read on, per theme. Mirrors tokens.css. */
export const SURFACES: Record<Mode, { surface: string; canvas: string; surface2: string; ink: string; paper: string }> = {
  light: { surface: '#ffffff', canvas: '#f8f8f8', surface2: '#f5f5f5', ink: '#171717', paper: '#ffffff' },
  dark: { surface: '#17171a', canvas: '#111113', surface2: '#1c1c20', ink: '#171717', paper: '#ffffff' },
};

export const DEFAULT_BRAND = '#0f7b6c';

const AA = 4.5;
const NON_TEXT = 3;

type Rgb = [number, number, number];
type Lch = { l: number; c: number; h: number };

export function parseHex(input: string): Rgb | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
  if (!m) return null;
  let hex = m[1]!;
  if (hex.length === 3) hex = hex.replace(/./g, (ch) => ch + ch);
  const n = Number.parseInt(hex, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function toHex(rgb: Rgb): string {
  return (
    '#' +
    rgb
      .map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0'))
      .join('')
  );
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function rgbToOklch([r, g, b]: Rgb): Lch {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: L, c: Math.hypot(A, B), h: Math.atan2(B, A) };
}

function oklchToLinear({ l: L, c, h }: Lch): Rgb {
  const A = c * Math.cos(h);
  const B = c * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (rgb: Rgb) => rgb.every((v) => v >= -1e-4 && v <= 1 + 1e-4);

/** OKLCH to sRGB, reducing chroma until the colour fits the sRGB gamut. */
function oklchToRgb(color: Lch): Rgb {
  const l = Math.min(1, Math.max(0, color.l));
  let lin = oklchToLinear({ ...color, l });
  if (!inGamut(lin)) {
    let lo = 0;
    let hi = color.c;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToLinear({ l, c: mid, h: color.h }))) lo = mid;
      else hi = mid;
    }
    lin = oklchToLinear({ l, c: lo, h: color.h });
  }
  return lin.map((v) => fromLinear(Math.min(1, Math.max(0, v)))) as Rgb;
}

export function luminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) throw new Error(`Not a colour: ${hex}`);
  const [r, g, b] = rgb.map(toLinear) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const hexAt = (base: Lch, l: number, c = base.c) => toHex(oklchToRgb({ l, c, h: base.h }));

/**
 * Walk the lightness of `base` from `start` in `step` until `ok` holds.
 * Returns the first passing colour, or the extreme (black or white end).
 */
function walk(base: Lch, start: number, step: number, ok: (hex: string) => boolean, c = base.c): string {
  for (let l = start; l >= 0 && l <= 1; l += step) {
    const hex = hexAt(base, l, c);
    if (ok(hex)) return hex;
  }
  return hexAt(base, step < 0 ? 0 : 1, c);
}

const passesAll = (hex: string, against: string[], min: number) => against.every((bg) => contrastRatio(hex, bg) >= min);

export function deriveBrand(input: string, mode: Mode): BrandTokens {
  const rgb = parseHex(input) ?? parseHex(DEFAULT_BRAND)!;
  const base = rgbToOklch(rgb);
  const s = SURFACES[mode];
  const white = s.paper;
  const ink = s.ink;

  // 1. The fill. In dark mode a very dark brand is lifted (and a glaring one
  //    calmed) so the main button still reads as the brand on a dark page.
  let fillL = base.l;
  if (mode === 'dark') fillL = Math.min(0.8, Math.max(0.56, fillL));
  let fill = hexAt(base, fillL);
  // A fill that almost vanishes into the page (white on white) is given a body.
  if (contrastRatio(fill, s.surface) < 1.4) {
    fill = walk(base, fillL, mode === 'light' ? -0.005 : 0.005, (hex) => contrastRatio(hex, s.surface) >= 1.4);
    fillL = rgbToOklch(parseHex(fill)!).l;
  }

  // 2. Text on the fill: prefer white; darken the fill a little to get there
  //    rather than switch to dark text, unless that changes the colour much.
  let onBrand: string;
  if (contrastRatio(fill, white) >= AA) {
    onBrand = white;
  } else {
    const darker = walk(base, fillL, -0.005, (hex) => contrastRatio(hex, white) >= AA);
    const shift = fillL - rgbToOklch(parseHex(darker)!).l;
    if (shift <= 0.1) {
      fill = darker;
      fillL -= shift;
      onBrand = white;
    } else {
      onBrand = ink;
      if (contrastRatio(fill, ink) < AA) fill = walk(base, fillL, 0.005, (hex) => contrastRatio(hex, ink) >= AA);
    }
  }
  const fillLch = rgbToOklch(parseHex(fill)!);

  // 3. Hover and press go a little darker (lighter in dark mode), and the
  //    other way when that would cost the text its contrast.
  const shade = (delta: number) => {
    const first = mode === 'light' ? -1 : 1;
    for (const d of [first, -first]) {
      const hex = hexAt(fillLch, fillLch.l + d * delta);
      if (contrastRatio(hex, onBrand) >= AA) return hex;
    }
    return fill;
  };
  const brandHover = shade(0.05);
  const brandPress = shade(0.09);

  // 4. The soft tint, then brand text that reads on every surface and on it.
  const softC = Math.min(base.c * (mode === 'light' ? 0.35 : 0.5), mode === 'light' ? 0.05 : 0.06);
  const brandSoft = hexAt(base, mode === 'light' ? 0.955 : 0.3, softC);
  const textOn = [s.surface, s.canvas, s.surface2, brandSoft];
  const brandText = passesAll(fill, textOn, AA)
    ? fill
    : walk(base, fillL, mode === 'light' ? -0.005 : 0.005, (hex) => passesAll(hex, textOn, AA));

  // 5. The focus ring: a non-text indicator, 3:1 against every surface.
  const ringOn = [s.surface, s.canvas, s.surface2];
  const ring = passesAll(fill, ringOn, NON_TEXT)
    ? fill
    : walk(base, fillL, mode === 'light' ? -0.005 : 0.005, (hex) => passesAll(hex, ringOn, NON_TEXT));

  return {
    brand: fill,
    brandHover,
    brandPress,
    onBrand,
    brandText,
    brandSoft,
    onBrandSoft: brandText,
    ring,
  };
}

const VAR_NAMES: Record<keyof BrandTokens, string> = {
  brand: '--brand',
  brandHover: '--brand-hover',
  brandPress: '--brand-press',
  onBrand: '--on-brand',
  brandText: '--brand-text',
  brandSoft: '--brand-soft',
  onBrandSoft: '--on-brand-soft',
  ring: '--ring',
};

export function brandDeclarations(tokens: BrandTokens): string {
  return (Object.keys(VAR_NAMES) as (keyof BrandTokens)[]).map((k) => `${VAR_NAMES[k]}:${tokens[k]};`).join('');
}

/**
 * CSS that applies one brand colour to everything under `scope` (the whole
 * page by default), in light, in dark, and when following the system theme.
 */
export function brandCss(color: string, scope = ':root'): string {
  // Unbranded primitives use the neutral action; installing a brand opts its scope into these roles.
  // The school's mark follows the brand set here, also where the owner workspace turns --brand neutral.
  const actions = '--action-fill:var(--brand);--action-hover:var(--brand-hover);--action-press:var(--brand-press);--action-ink:var(--on-brand);--school:var(--brand);--on-school:var(--on-brand);';
  const light = brandDeclarations(deriveBrand(color, 'light')) + actions;
  const dark = brandDeclarations(deriveBrand(color, 'dark')) + actions;
  const inner = scope === ':root' ? '' : ' ';
  const sel = (theme: string) =>
    scope === ':root' ? `[data-theme="${theme}"]` : `${scope}[data-theme="${theme}"],[data-theme="${theme}"]${inner}${scope},${scope} [data-theme="${theme}"]`;
  return [
    `${scope},${sel('light')}{${light}}`,
    `${sel('dark')}{${dark}}`,
    `@media (prefers-color-scheme: dark){${scope === ':root' ? ':root:not([data-theme="light"])' : `:root:not([data-theme="light"]) ${scope}:not([data-theme="light"])`}{${dark}}}`,
  ].join('\n');
}

/** True when `input` is a colour this engine accepts. */
export const isBrandColor = (input: string) => parseHex(input) !== null;
