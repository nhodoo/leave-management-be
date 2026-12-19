import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const parentImport = {
  regex: '^\\.\\./',
  message: 'Use @/ for src or @db-scripts/ for database scripts.',
};

export default [
  { ignores: ['dist/**', 'node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [parentImport] }],
    },
  },
  {
    files: ['**/*.controller.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: ['@prisma/client', 'pg'],
          patterns: [
            parentImport,
            {
              regex:
                '^@db-scripts/|(^|/)(db|repositories)(/|$)|\\.repository(\\.[jt]s)?$',
              message: 'Controllers must access data through a service.',
            },
          ],
        },
      ],
    },
  },
];
