// Flat config, repo-wide (ESLint 10 resolves this by walking up from each linted file,
// so every workspace's `eslint src` uses it — one lint policy, no per-workspace drift).
//
// Scope at P1.T1: correctness and hygiene only. The rules that enforce RULES.md
// (no floats on money paths, no client-tree process.env, no dynamic SQL, crypto
// misuse) are semgrep's job in CI gate 3 at P1.T4 — not duplicated here.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/.next/**',
      '**/.turbo/**',
      '**/coverage/**',
      '**/node_modules/**',
      'docs/**',
    ],
  },
  js.configs.recommended,
  // TYPE-CHECKED, not plain `recommended`. semgrep (CI gate 3, P1.T4) cannot do
  // type-aware promise analysis, and this is the defect class that makes a
  // double-entry write silently not happen: a dropped `await` on a ledger insert,
  // a `.then`-less async posting call, an async predicate passed where a sync one
  // is expected. All of those type-check clean and lint clean under `recommended`.
  // Enabling it now, while the tree is empty, is far cheaper than retrofitting it
  // under P1.T6's posting library.
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        // Resolves each file to its own workspace tsconfig. Spec files are inside
        // those projects on purpose — see the tsconfig/tsconfig.build split.
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      // Money code is written against explicit types; an implicit any in a
      // settlement path is exactly the class of defect RULES.md §2 exists to stop.
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // RULES.md §9.2: the redaction deny-list is CI-tested and secrets must never
      // be logged. Stray console calls in services are how that leaks by accident.
      'no-console': 'error',
      eqeqeq: ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
  {
    // Next.js route handlers and components are browser/edge-shaped.
    files: ['frontend/checkout/**/*.tsx', 'frontend/dashboard/**/*.tsx', 'frontend/admin/**/*.tsx'],
    languageOptions: {
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    files: ['**/*.spec.ts', '**/*.spec.tsx'],
    rules: { 'no-console': 'off' },
  },
);
