import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default [
  { ignores: ['dist/**', 'node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.controller.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: ['@prisma/client', 'pg'],
          patterns: [
            {
              regex: '(^|/)(db|repositories)(/|$)|\\.repository(\\.[jt]s)?$',
              message: 'Controllers must access data through a service.',
            },
          ],
        },
      ],
    },
  },
];
