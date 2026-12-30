import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vitest/config'

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

const domTests = [
  'registry/**/*.test.tsx',
  'src/hooks/**/*.test.{ts,tsx}',
  'src/theme/**/*.test.tsx',
  'src/utils/dom/download.test.ts',
  'src/utils/dom/lazy-with-retry.test.tsx',
  'src/api/dev-login.test.ts',
  'src/i18n/create-i18n.test.ts',
  'src/payment-notice/index.test.ts',
  'src/tokens/theme-init.test.ts',
]

// Files that mock module graphs (vi.mock / vi.resetModules) or own module singletons stay isolated.
const isolatedUnitTests = [
  'src/cli/index.test.ts',
  'src/cli/commands/add.test.ts',
  'src/cli/commands/init.test.ts',
  'src/cli/commands/service-add.test.ts',
  'src/i18n/create-i18n-singleton.test.ts',
]

const isolatedDomTests = [
  'src/hooks/use-current-user.test.tsx',
  'src/hooks/use-permissions.test.tsx',
  'src/tokens/theme-init.test.ts',
]

export default defineConfig({
  resolve: {
    // Registry composites are authored against app-style aliases; tests resolve them
    // to the primitive registry sources and the test-only utility fixture.
    alias: [
      {
        find: /^@\/components\/ui\/(.*)$/,
        replacement: here('registry/netix/ui/$1'),
      },
      { find: '@/lib/utils', replacement: here('registry/_fixtures/lib/utils') },
      { find: 'netix-frontend/api', replacement: here('src/api/index.ts') },
      { find: 'netix-frontend/auth', replacement: here('src/auth/index.ts') },
      { find: 'netix-frontend/hooks', replacement: here('src/hooks/index.ts') },
      { find: 'netix-frontend/i18n', replacement: here('src/i18n/index.ts') },
      { find: 'netix-frontend/theme', replacement: here('src/theme/index.ts') },
      { find: 'netix-frontend/tokens', replacement: here('src/tokens/index.ts') },
      { find: 'netix-frontend/utils', replacement: here('src/utils/index.ts') },
    ],
  },
  test: {
    globals: true,
    coverage: {
      provider: 'v8',
      include: ['src/**', 'registry/netix/components/**'],
      exclude: ['src/tokens/tokens.ts'],
      // vitest 4 always folds glob-matched files back into the global gate, so both gates are globs.
      thresholds: {
        'src/!(theme|cli)/**': { statements: 100, branches: 100, functions: 100, lines: 100 },
        'src/@(theme|cli)/**': { statements: 90, branches: 90, functions: 90, lines: 90 },
        'registry/netix/components/**': {
          statements: 90,
          branches: 90,
          functions: 90,
          lines: 90,
        },
      },
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          isolate: false,
          include: ['**/*.test.{ts,tsx}'],
          exclude: ['node_modules/**', 'dist/**', ...domTests, ...isolatedUnitTests],
        },
      },
      {
        extends: true,
        test: {
          name: 'unit-isolated',
          environment: 'node',
          include: isolatedUnitTests,
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          isolate: false,
          setupFiles: ['vitest.setup.ts'],
          include: domTests,
          exclude: isolatedDomTests,
        },
      },
      {
        extends: true,
        test: {
          name: 'dom-isolated',
          environment: 'jsdom',
          setupFiles: ['vitest.setup.ts'],
          include: isolatedDomTests,
        },
      },
    ],
  },
})
