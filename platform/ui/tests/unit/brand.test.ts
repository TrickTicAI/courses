import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_BRAND, SURFACES, brandCss, contrastRatio, deriveBrand, type Mode } from '../../src/lib/brand';

const AA = 4.5;

/** Every hue at several lightness and saturation levels, plus the awkward ones. */
function sampleColours(): string[] {
  const out = ['#000000', '#ffffff', '#808080', '#ffff00', '#00ff00', '#00ffff', '#ff00ff', '#ff0000', '#0000ff', '#ffd400', '#1e90ff', '#0f7b6c'];
  for (let h = 0; h < 360; h += 15) {
    for (const s of [0.35, 0.7, 1]) {
      for (const l of [0.2, 0.35, 0.5, 0.65, 0.8, 0.92]) {
        const c = (1 - Math.abs(2 * l - 1)) * s;
        const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
        const m = l - c / 2;
        const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
        out.push('#' + [r, g, b].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join(''));
      }
    }
  }
  return out;
}

describe('deriveBrand', () => {
  const colours = sampleColours();
  for (const mode of ['light', 'dark'] as Mode[]) {
    it(`meets WCAG AA for ${colours.length} brand colours in ${mode}`, () => {
      const s = SURFACES[mode];
      const failures: string[] = [];
      for (const hex of colours) {
        const t = deriveBrand(hex, mode);
        const checks: [string, string, string, number][] = [
          ['onBrand/brand', t.onBrand, t.brand, AA],
          ['onBrand/hover', t.onBrand, t.brandHover, AA],
          ['onBrand/press', t.onBrand, t.brandPress, AA],
          ['brandText/surface', t.brandText, s.surface, AA],
          ['brandText/canvas', t.brandText, s.canvas, AA],
          ['brandText/surface2', t.brandText, s.surface2, AA],
          ['onBrandSoft/brandSoft', t.onBrandSoft, t.brandSoft, AA],
          ['ring/surface', t.ring, s.surface, 3],
          ['ring/canvas', t.ring, s.canvas, 3],
        ];
        for (const [name, a, b, min] of checks) {
          const ratio = contrastRatio(a, b);
          if (ratio < min) failures.push(`${hex} ${name} ${ratio.toFixed(2)}`);
        }
      }
      expect(failures).toEqual([]);
    });
  }

  it('keeps a brand colour that already works as it is', () => {
    expect(deriveBrand('#0f7b6c', 'light').brand).toBe('#0f7b6c');
    expect(deriveBrand('#1e3a8a', 'light').brand).toBe('#1e3a8a');
  });

  it('falls back to the default brand for input that is not a colour', () => {
    expect(deriveBrand('not a colour', 'light')).toEqual(deriveBrand(DEFAULT_BRAND, 'light'));
  });

  it('writes CSS for light, dark and the system theme', () => {
    const css = brandCss('#e11d48');
    expect(css).toContain(':root');
    expect(css).toContain('[data-theme="dark"]');
    expect(css).toContain('prefers-color-scheme: dark');
    expect(css).toContain(`--brand:${deriveBrand('#e11d48', 'light').brand}`);
  });
});

describe('tokens.css', () => {
  const css = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');
  const block = (selector: RegExp) => {
    const m = selector.exec(css);
    if (!m) throw new Error(`no block ${selector}`);
    const start = css.indexOf('{', m.index) + 1;
    let depth = 1;
    let i = start;
    while (depth && i < css.length) {
      if (css[i] === '{') depth++;
      if (css[i] === '}') depth--;
      i++;
    }
    const body = css.slice(start, i - 1);
    return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((x) => [x[1], x[2]!.trim()]));
  };
  const light = block(/:root,\s*\[data-theme='light'\]/);
  const dark = block(/\[data-theme='dark'\]\s*\{/);
  const system = block(/:root:not\(\[data-theme='light'\]\)/);
  const themes: [Mode, Record<string, string>][] = [
    ['light', light],
    ['dark', dark],
  ];

  it('holds the default brand exactly as deriveBrand computes it', () => {
    for (const [mode, vars] of themes) {
      const t = deriveBrand(DEFAULT_BRAND, mode);
      expect(vars['--brand']).toBe(t.brand);
      expect(vars['--brand-hover']).toBe(t.brandHover);
      expect(vars['--brand-press']).toBe(t.brandPress);
      expect(vars['--on-brand']).toBe(t.onBrand);
      expect(vars['--brand-text']).toBe(t.brandText);
      expect(vars['--brand-soft']).toBe(t.brandSoft);
      expect(vars['--ring']).toBe(t.ring);
    }
  });

  it('mirrors brand.ts surfaces', () => {
    for (const [mode, vars] of themes) {
      expect(vars['--surface']).toBe(SURFACES[mode].surface);
      expect(vars['--canvas']).toBe(SURFACES[mode].canvas);
      expect(vars['--surface-2']).toBe(SURFACES[mode].surface2);
    }
  });

  it('gives the system dark theme the same values as the dark theme', () => {
    for (const [key, value] of Object.entries(system)) expect(dark[key], key).toBe(value);
    for (const key of Object.keys(dark)) if (!['--danger-fill', '--on-danger'].includes(key)) expect(system[key], key).toBeDefined();
  });

  it('keeps every text colour at AA on every surface, in both themes', () => {
    const failures: string[] = [];
    for (const [mode, v] of themes) {
      const surfaces = ['--canvas', '--surface', '--surface-2'];
      for (const text of ['--fg', '--fg-2', '--fg-3', '--success', '--warning', '--danger', '--info']) {
        for (const bg of surfaces) {
          const r = contrastRatio(v[text]!, v[bg]!);
          if (r < AA) failures.push(`${mode} ${text} on ${bg}: ${r.toFixed(2)}`);
        }
      }
      for (const tone of ['success', 'warning', 'danger', 'info']) {
        const r = contrastRatio(v[`--${tone}`]!, v[`--${tone}-soft`]!);
        if (r < AA) failures.push(`${mode} ${tone} on its soft fill: ${r.toFixed(2)}`);
        const fg = contrastRatio(v['--fg']!, v[`--${tone}-soft`]!);
        if (fg < AA) failures.push(`${mode} fg on ${tone}-soft: ${fg.toFixed(2)}`);
      }
      const fg2 = contrastRatio(v['--fg-3']!, v['--surface-3']!);
      if (fg2 < AA) failures.push(`${mode} fg-3 on surface-3: ${fg2.toFixed(2)}`);
    }
    const danger = contrastRatio(light['--on-danger']!, light['--danger-fill']!);
    if (danger < AA) failures.push(`on-danger on danger-fill ${danger.toFixed(2)}`);
    expect(failures).toEqual([]);
  });
});
