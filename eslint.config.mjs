import ts from 'typescript-eslint';
import { boundary } from './scripts/module-boundary.mjs';
export default ts.config(
  {
    ignores: ['**/.next/**', 'platform/ui/gallery/out/**', '**/test-results/**', '**/dist/**', '**/*.gen.ts', '**/next-env.d.ts', '**/node_modules/**'],
  },
  ...ts.configs.recommended,
  {
    files: ['**/*.{ts,tsx,mjs,cjs}'],
    plugins: { courses: { rules: { boundary } } },
    rules: { 'courses/boundary': 'error' },
  },
  { files: ['**/*.cjs'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
);
