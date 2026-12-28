import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'

async function tryImportDefault(specifier) {
  try {
    const mod = await import(specifier)
    return mod.default ?? mod
  } catch {
    return null
  }
}

const [prettier, simpleImportSort, unusedImports] = await Promise.all([
  tryImportDefault('eslint-config-prettier'),
  tryImportDefault('eslint-plugin-simple-import-sort'),
  tryImportDefault('eslint-plugin-unused-imports'),
])

const optionalPlugins = {}
const optionalRules = {}

if (simpleImportSort) {
  optionalPlugins['simple-import-sort'] = simpleImportSort
  optionalRules['simple-import-sort/imports'] = 'warn'
  optionalRules['simple-import-sort/exports'] = 'warn'
}

if (unusedImports) {
  optionalPlugins['unused-imports'] = unusedImports
  optionalRules['unused-imports/no-unused-imports'] = 'error'
}

// Fleet base preset with anti-slop guardrails merged from eslint-strict.
// Spread it into your own config. Optional plugins activate automatically when installed.
export const base = [
  ...tseslint.config({
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: { ecmaVersion: 2020, globals: globals.browser },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      ...optionalPlugins,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-expect-error': 'allow-with-description',
          'ts-ignore': true,
          'ts-nocheck': true,
          'ts-check': false,
        },
      ],
      'no-empty': ['error', { allowEmptyCatch: false }],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'smart'],
      curly: ['error', 'multi-line', 'consistent'],
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      ...optionalRules,
    },
  }),
  ...(prettier ? [prettier] : []),
]

export default base
