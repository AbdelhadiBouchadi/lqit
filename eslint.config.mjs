import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

/** Punctuation and symbols are the only literals allowed in JSX; every word goes through next-intl. */
const ALLOWED_JSX_STRINGS = [
  ':',
  '·',
  '/',
  '|',
  '(',
  ')',
  '-',
  '–',
  '…',
  ',',
  '.',
  '•',
  '%',
  '+',
  '×',
  '→',
  '←',
  '*',
  '#',
];

/** Attributes a user reads or a screen reader speaks: never a literal. */
const VISIBLE_ATTRIBUTES =
  '/^(aria-label|aria-description|aria-placeholder|aria-valuetext|alt|title|placeholder|label)$/';

const TRPC_LEGACY = {
  name: '@trpc/react-query',
  message:
    'Legacy integration. Use @trpc/tanstack-react-query (useTRPC + queryOptions), docs/03-trpc.md.',
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,

  // ── Everywhere ──────────────────────────────────────────────
  {
    rules: {
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { fixStyle: 'separate-type-imports' },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-imports': ['error', { paths: [TRPC_LEGACY] }],
    },
  },

  // ── process.env only in src/env.ts (AGENTS.md §4 rule 8) ─────
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/env.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message:
            'Use `env` from `@/env`: src/env.ts is the only file that reads process.env.',
        },
      ],
    },
  },

  // ── Slices: never another slice's server code ────────────────
  {
    files: ['src/modules/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [TRPC_LEGACY],
          patterns: [
            {
              group: ['@/modules/*/server/*', '@/modules/*/server/**'],
              message:
                "A slice never imports another slice's server code. Routers meet only in src/trpc/routers/_app.ts.",
            },
          ],
        },
      ],
    },
  },

  // ── Client code: no database ─────────────────────────────────
  // Listed after the slice block so these files get both restrictions (a later block replaces the rule's options).
  {
    files: ['src/**/ui/**/*.{ts,tsx}', 'src/**/hooks/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [TRPC_LEGACY],
          patterns: [
            {
              group: [
                '@/database',
                '@/database/*',
                'drizzle-orm',
                'drizzle-orm/*',
              ],
              message:
                'UI and hooks never touch the database: read data through tRPC (useTRPC + useSuspenseQuery).',
            },
            {
              group: ['@/modules/*/server/*', '@/modules/*/server/**'],
              message:
                "A slice never imports another slice's server code. Routers meet only in src/trpc/routers/_app.ts.",
            },
          ],
        },
      ],
    },
  },

  // ── No hard-coded UI strings (docs/08-i18n.md §3) ─────────────
  // jsx-no-literals with `ignoreProps: false` flags EVERY string attribute (className, role, lang…), so props are
  // left to the second rule, which bans literals only in the attributes a user reads or hears.
  {
    files: [
      'src/app/**/*.tsx',
      'src/modules/**/ui/**/*.tsx',
      'src/components/shared/**/*.tsx',
    ],
    rules: {
      'react/jsx-no-literals': [
        'error',
        {
          noStrings: true,
          ignoreProps: true,
          allowedStrings: ALLOWED_JSX_STRINGS,
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: `JSXAttribute[name.name=${VISIBLE_ATTRIBUTES}] > Literal`,
          message:
            'User-visible attribute: use a translated string from next-intl (t(...)).',
        },
        {
          selector: `JSXAttribute[name.name=${VISIBLE_ATTRIBUTES}] > JSXExpressionContainer > :matches(Literal, TemplateLiteral)`,
          message:
            'User-visible attribute: use a translated string from next-intl (t(...)).',
        },
      ],
    },
  },

  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    '.trigger/**',
    'drizzle/**',
    'playwright-report/**',
    'test-results/**',
    'brand/**',
    '.claude/**',
    '.agents/**',
  ]),
]);

export default eslintConfig;
