#!/usr/bin/env node
/**
 * Design-token check (docs/design/building-screens.md).
 *
 * Fails when product code outside platform/ui styles itself instead of using
 * the design system: literal colours, Tailwind's stock palette, arbitrary
 * Tailwind values (`text-[13px]`, `bg-[#fff]`, `w-[312px]`), inline styles
 * with literal values, CSS with literal colours, sizes, radii or shadows, and
 * direct imports of the primitives the design system wraps.
 *
 * A line can opt out with a comment on it or on the line above:
 *   // design-tokens-ignore: <reason>
 * Files that predate the design system are counted in
 * design-tokens.baseline.json; a file's count may only shrink.
 *
 *   node platform/ui/scripts/check-design-tokens.mjs            check
 *   node platform/ui/scripts/check-design-tokens.mjs --update   rewrite the baseline (only shrinks are accepted in review)
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const UI_ROOT = resolve(here, '..');
export const REPO_ROOT = resolve(UI_ROOT, '../..');
const BASELINE = join(UI_ROOT, 'design-tokens.baseline.json');

/** Where product code lives. platform/ui is the one place allowed to hold literals. */
export const ROOTS = ['apps', 'modules', 'platform'];
const SKIP_DIRS = new Set(['node_modules', '.next', 'out', 'dist', 'build', 'coverage', '.turbo', 'test-results', 'playwright-report', '__snapshots__']);
/** Paths that legitimately hold literal styles: the design system itself, and e-mail templates (mail clients do not read CSS variables). */
const EXEMPT = [/^platform\/ui\//, /^platform\/email\//, /\/emails?\//, /\.gen\.ts$/];
const SOURCE = /\.(tsx?|jsx?|mjs|cjs|css|scss)$/;
const TEST = /(\.test\.|\.spec\.|\/tests?\/|\/e2e\/)/;

const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black';
const COLOR_UTIL = 'bg|text|border|border-[xytrblse]|ring|ring-offset|fill|stroke|from|via|to|outline|decoration|shadow|accent|caret|divide|placeholder';

/** Layout templates (grid tracks, aspect ratios) may use arbitrary values, as long as they hold no px or colour. */
const LAYOUT_UTILS = /^(?:grid-cols|grid-rows|col|row|aspect|grid-areas|grid-template-areas|area)$/;

export const RULES = [
  {
    id: 'stock-palette',
    why: "Tailwind's stock colours bypass the theme; use a token (bg-surface, text-fg-2, bg-brand, text-danger).",
    test: (line) => new RegExp(`(?:^|[\\s"'\`:])(?:[\\w-]+:)*(?:${COLOR_UTIL})-(?:${PALETTE})(?:-\\d{2,3})?(?:/\\d+)?(?=$|[\\s"'\`])`).test(line),
  },
  {
    id: 'arbitrary-value',
    why: 'Arbitrary Tailwind values make one-off sizes and colours; use the scale or add a token to platform/ui.',
    test: (line) =>
      [...line.matchAll(/(?:^|[\s"'`:])(?:[\w-]+:)*-?([a-z][\w-]*)-\[([^\]\s]+)\](?=$|[\s"'`])/g)].some(
        ([, util, value]) => !(LAYOUT_UTILS.test(util) && !/\dpx|#|rgb|hsl|oklch/.test(value)),
      ) || /(?:^|[\s"'`])\[[a-z-]+:[^\]\s]+\](?=$|[\s"'`])/.test(line),
  },
  {
    id: 'literal-colour',
    why: 'A literal colour does not follow the brand, dark mode or contrast rules; use a token.',
    test: (line, kind) =>
      kind === 'css'
        ? /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(/.test(line.replace(/var\([^)]*\)/g, ''))
        : /(['"`])#[0-9a-fA-F]{3,8}\1|\b(?:rgba?|hsla?|oklch|oklab|hwb)\(\s*\d/.test(line),
  },
  {
    id: 'inline-style',
    why: 'Inline styles with literal values sit outside the system; use classes (a CSS variable set from data is fine).',
    test: (line, kind) => kind === 'tsx' && /style=\{\{(?![^}]*--)[^}]*(?:\d+(?:px|rem|em)|['"]#|rgb|hsl|fontSize|fontWeight|boxShadow|borderRadius|color:|background)/.test(line),
  },
  {
    id: 'css-literal',
    why: 'Literal font sizes, radii and shadows in CSS skip the scale; use var(--text-*), var(--radius-*), var(--shadow-*).',
    test: (line, kind) =>
      kind === 'css' &&
      /^\s*(?:font-size|border-radius|box-shadow|font-weight|line-height|letter-spacing)\s*:(?!\s*(?:var\(|inherit|none|0\b|initial|unset))/.test(line),
  },
  {
    id: 'primitive-import',
    why: 'Feature code uses the shared pieces from @platform/ui, not the primitives they wrap.',
    test: (line) => /from\s+['"](?:@base-ui\/react|@base-ui-components\/react|@radix-ui\/[\w-]+|sonner|vaul|cmdk|@headlessui\/react)(?:\/[\w-]+)?['"]/.test(line),
  },
];

function kindOf(file) {
  if (/\.(css|scss)$/.test(file)) return 'css';
  if (/\.(tsx|jsx)$/.test(file)) return 'tsx';
  return 'ts';
}

/** Findings in one file's text: [{ rule, line, text }]. */
export function scan(text, file) {
  const kind = kindOf(file);
  const lines = text.split('\n');
  const findings = [];
  lines.forEach((line, i) => {
    const ignored = /design-tokens-ignore:\s*\S/.test(line) || /design-tokens-ignore:\s*\S/.test(lines[i - 1] ?? '');
    if (ignored) return;
    const stripped = kind === 'css' ? line.replace(/\/\*.*?\*\//g, '') : line.replace(/^\s*(\/\/|\*|\/\*).*$/, '');
    for (const rule of RULES) {
      if (rule.test(stripped, kind)) findings.push({ rule: rule.id, line: i + 1, text: line.trim().slice(0, 160) });
    }
  });
  return findings;
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name) || name.startsWith('.')) continue;
    const path = join(dir, name);
    const st = statSync(path);
    if (st.isDirectory()) yield* walk(path);
    else if (SOURCE.test(name)) yield path;
  }
}

export function scanRepo(root = REPO_ROOT, roots = ROOTS) {
  const result = {};
  for (const r of roots) {
    const dir = join(root, r);
    if (!existsSync(dir)) continue;
    for (const path of walk(dir)) {
      const rel = relative(root, path).split(sep).join('/');
      if (EXEMPT.some((re) => re.test(rel)) || TEST.test('/' + rel)) continue;
      const findings = scan(readFileSync(path, 'utf8'), rel);
      if (findings.length) result[rel] = findings;
    }
  }
  return result;
}

/** Compare findings with the baseline: new files and grown counts fail. */
export function compare(found, baseline) {
  const failures = [];
  for (const [file, findings] of Object.entries(found)) {
    const allowed = baseline[file] ?? 0;
    if (findings.length > allowed) failures.push({ file, allowed, findings });
  }
  const shrunk = Object.entries(baseline)
    .filter(([file, count]) => (found[file]?.length ?? 0) < count)
    .map(([file, count]) => ({ file, was: count, now: found[file]?.length ?? 0 }));
  return { failures, shrunk };
}

function main() {
  const update = process.argv.includes('--update');
  const found = scanRepo();
  const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')).files ?? {} : {};
  if (update) {
    const files = Object.fromEntries(Object.entries(found).map(([f, list]) => [f, list.length]).sort());
    writeFileSync(
      BASELINE,
      JSON.stringify({ note: 'Files that predate the design system. Counts may only shrink; new code has no entry.', files }, null, 2) + '\n',
    );
    console.log(`design tokens: baseline written with ${Object.keys(files).length} files`);
    return;
  }
  const { failures, shrunk } = compare(found, baseline);
  for (const { file, was, now } of shrunk) console.log(`design tokens: ${file} dropped from ${was} to ${now}; run with --update to lock it in`);
  if (failures.length === 0) {
    console.log(`design tokens: ok (${Object.keys(found).length} baselined files, no new findings)`);
    return;
  }
  for (const { file, allowed, findings } of failures) {
    console.error(`\n${file}: ${findings.length} findings${allowed ? ` (baseline ${allowed})` : ''}`);
    for (const f of findings) {
      const rule = RULES.find((r) => r.id === f.rule);
      console.error(`  ${file}:${f.line} [${f.rule}] ${f.text}\n    ${rule.why}`);
    }
  }
  console.error('\ndesign tokens: build screens from @platform/ui (docs/design/building-screens.md).');
  process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
