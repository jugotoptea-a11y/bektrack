/**
 * Reglas compartidas de frontera arquitectónica del monorepo BecaTrack (SDD §10.1).
 * Cableadas en `apps/web/eslint.config.mjs`, `packages/contracts/eslint.config.mjs`
 * y `apps/mobile/eslint.config.mjs`.
 */

export const contractsBoundaries = {
  files: ['src/**/*.ts', 'src/**/*.tsx'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        paths: [
          {
            name: '@prisma/client',
            message: '@becatrack/contracts debe ser puro Zod sin @prisma/client.',
          },
          {
            name: 'react',
            message: '@becatrack/contracts no puede importar React.',
          },
          {
            name: 'react-native',
            message: '@becatrack/contracts no puede importar React Native.',
          },
          {
            name: 'next',
            message: '@becatrack/contracts no puede importar Next.js.',
          },
          {
            name: 'expo',
            message: '@becatrack/contracts no puede importar Expo.',
          },
          {
            name: 'buffer',
            message: 'Usa TextEncoder en lugar de buffer en @becatrack/contracts.',
          },
        ],
        patterns: [
          {
            regex:
              '^(node:|next/|expo-|@expo/|react-|@prisma/|tailwindcss|@becatrack/web|@becatrack/mobile)',
            message:
              '@becatrack/contracts solo puede depender de zod (sin Node, Prisma, Next, Expo, React ni Tailwind).',
          },
          {
            group: ['../../apps/*', '../apps/*'],
            message:
              '@becatrack/contracts no puede importar código desde apps/.',
          },
        ],
      },
    ],
  },
};

export const webBoundaries = {
  files: ['src/**/*.ts', 'src/**/*.tsx', 'tests/**/*.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        paths: [
          {
            name: 'react-native',
            message: 'apps/web no puede importar react-native.',
          },
          {
            name: 'expo',
            message: 'apps/web no puede importar Expo.',
          },
        ],
        patterns: [
          {
            regex: '^(@becatrack/mobile|expo-|@expo/|react-native-)',
            message: 'apps/web no puede importar módulos exclusivos de apps/mobile.',
          },
          {
            group: ['../mobile/*', '../../apps/mobile/*'],
            message: 'apps/web no puede importar módulos exclusivos de apps/mobile.',
          },
        ],
      },
    ],
  },
};

export const mobileBoundaries = {
  files: ['app/**/*.ts', 'app/**/*.tsx', 'src/**/*.ts', 'src/**/*.tsx'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        paths: [
          {
            name: '@prisma/client',
            message: 'apps/mobile no puede importar @prisma/client.',
          },
          {
            name: 'next',
            message: 'apps/mobile no puede importar Next.js.',
          },
        ],
        patterns: [
          {
            regex: '^(node:|next/|@prisma/|@becatrack/web)',
            message:
              'apps/mobile debe comunicarse vía /api/v1/* y compartir tipos únicamente desde @becatrack/contracts.',
          },
          {
            group: ['../web/*', '../../apps/web/*'],
            message:
              'apps/mobile debe comunicarse vía /api/v1/* y compartir tipos únicamente desde @becatrack/contracts.',
          },
        ],
      },
    ],
  },
};
