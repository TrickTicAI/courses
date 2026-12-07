import { describe, expect, it } from 'vitest';
// @ts-expect-error: plain ESM script without types
import { compare, scan } from '../../scripts/check-design-tokens.mjs';

type Finding = { rule: string; line: number };
const rules = (text: string, file = 'modules/x/web/page.tsx') => (scan(text, file) as Finding[]).map((f) => f.rule);

describe('design-token check', () => {
  it('passes screens built from tokens and shared pieces', () => {
    const ok = `
      import { Button, Card } from '@platform/ui';
      export const A = () => <Card className="grid gap-4 bg-surface p-5 text-fg-2 lg:grid-cols-[minmax(0,1fr)_20rem]"><Button variant="primary">Go</Button></Card>;
      const style = { '--progress': value } as React.CSSProperties;
      <a href="#section-2">jump</a>
    `;
    expect(rules(ok)).toEqual([]);
  });

  it("fails Tailwind's stock palette", () => {
    expect(rules('<div className="bg-red-500 text-white" />')).toContain('stock-palette');
    expect(rules('<div className="hover:border-slate-200/50" />')).toContain('stock-palette');
  });

  it('fails arbitrary sizes and colours', () => {
    expect(rules('<p className="text-[13px]" />')).toContain('arbitrary-value');
    expect(rules('<div className="bg-[#f5f5f5]" />')).toContain('arbitrary-value');
    expect(rules('<div className="max-w-[1600px]" />')).toContain('arbitrary-value');
    expect(rules('<div className="grid-cols-[200px_1fr]" />')).toContain('arbitrary-value');
  });

  it('fails literal colours in code and CSS', () => {
    expect(rules("const c = '#1a2b3c';")).toContain('literal-colour');
    expect(rules('.x { color: #333; }', 'apps/web/app/x.css')).toContain('literal-colour');
    expect(rules('.x { background: rgb(0 0 0 / 0.2); }', 'apps/web/app/x.css')).toContain('literal-colour');
    expect(rules('.x { color: var(--fg); }', 'apps/web/app/x.css')).toEqual([]);
  });

  it('fails inline styles with literal values, allows CSS variables', () => {
    expect(rules('<div style={{ fontSize: 13 }} />')).toContain('inline-style');
    expect(rules("<div style={{ color: '#fff' }} />")).toContain('inline-style');
    expect(rules("<div style={{ '--value': `${n}%` }} />")).toEqual([]);
  });

  it('fails literal sizes, radii and shadows in CSS', () => {
    expect(rules('.x {\n  font-size: 13px;\n}', 'apps/web/a.css')).toContain('css-literal');
    expect(rules('.x {\n  border-radius: 6px;\n}', 'apps/web/a.css')).toContain('css-literal');
    expect(rules('.x {\n  font-size: var(--text-sm);\n}', 'apps/web/a.css')).toEqual([]);
  });

  it('fails importing the primitives the design system wraps', () => {
    expect(rules("import { Dialog } from '@base-ui/react/dialog';")).toContain('primitive-import');
    expect(rules("import { toast } from 'sonner';")).toContain('primitive-import');
    expect(rules("import { Dialog, toast } from '@platform/ui';")).toEqual([]);
  });

  it('respects a reasoned ignore comment on the line or the line above', () => {
    expect(rules('// design-tokens-ignore: the store badge keeps its own black\n<div className="bg-black" />')).toEqual([]);
    expect(rules('<div className="bg-black" /> {/* design-tokens-ignore: store badge */}')).toEqual([]);
    expect(rules('// design-tokens-ignore:\n<div className="bg-black" />')).toContain('stock-palette');
  });

  it('lets baselined files shrink but never grow, and fails new files', () => {
    const found = { 'apps/old.tsx': [{}, {}], 'modules/new.tsx': [{}] };
    const { failures, shrunk } = compare(found, { 'apps/old.tsx': 3 });
    expect(failures.map((f: { file: string }) => f.file)).toEqual(['modules/new.tsx']);
    expect(shrunk).toEqual([{ file: 'apps/old.tsx', was: 3, now: 2 }]);
    expect(compare({ 'apps/old.tsx': [{}, {}, {}, {}] }, { 'apps/old.tsx': 3 }).failures).toHaveLength(1);
  });
});
