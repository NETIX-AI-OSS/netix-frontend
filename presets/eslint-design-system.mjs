// Opt-in guardrail for the copied primitives in components/ui: the checks apps carried as
// scripts/check-design-system.mjs. Spread it after your own config; the parser is yours.

// Not \b: a Tailwind arbitrary value puts `_` before the function.
const RAW_COLOR =
  /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|(?<![a-zA-Z0-9-])(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/

const APP_IMPORT =
  /^(?:@\/(?:client|pages|hooks|conf)(?:\/|$)|(?:client|pages|hooks|conf)\/|(?:@\/)?components\/(?!ui)|netix-frontend\/(?:ui|tokens|auth|client))/

/** Primitives that take keyboard focus themselves. */
const FOCUS_REQUIRED = new Set(
  [
    'alert-dialog',
    'breadcrumb',
    'checkbox',
    'command',
    'dialog',
    'input',
    'radio-group',
    'select',
    'sheet',
    'switch',
  ].map((name) => `${name}.tsx`),
)

// shadcn primitives may also delegate focus styling to Button, or show cmdk's selected state.
const FOCUS_TREATMENT = /focus(?:-visible)?[:=]|data-(?:\[)?(?:highlighted|selected)|<Button\b/

const noRawColor = {
  meta: {
    type: 'problem',
    schema: [],
    messages: { color: 'Raw color value. Use a design token.' },
  },
  create(context) {
    const check = (node, value) => {
      const match = typeof value === 'string' && RAW_COLOR.exec(value)
      // A mask's color is an alpha channel, which no token can express.
      if (match && !/mask/i.test(context.sourceCode.lines[node.loc.start.line - 1])) {
        context.report({ node, messageId: 'color' })
      }
    }
    return {
      Literal: (node) => check(node, node.value),
      TemplateElement: (node) => check(node, node.value.raw),
      JSXText: (node) => check(node, node.value),
    }
  },
}

const noAppImports = {
  meta: {
    type: 'problem',
    schema: [],
    messages: { import: "A primitive stays presentation-only: it cannot import '{{source}}'." },
  },
  create(context) {
    const check = (node) => {
      const source = node.source?.value
      if (typeof source === 'string' && APP_IMPORT.test(source)) {
        context.report({ node, messageId: 'import', data: { source } })
      }
    }
    return {
      ImportDeclaration: check,
      ImportExpression: check,
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
    }
  },
}

const focusVisible = {
  meta: {
    type: 'problem',
    schema: [],
    messages: { focus: 'Missing keyboard focus treatment (a focus-visible: style).' },
  },
  create(context) {
    const name = context.filename.split(/[\\/]/).pop()
    return {
      Program(node) {
        if (FOCUS_REQUIRED.has(name) && !FOCUS_TREATMENT.test(context.sourceCode.text)) {
          context.report({ node, messageId: 'focus' })
        }
      },
    }
  },
}

export const designSystemPlugin = {
  meta: { name: 'netix-design-system' },
  rules: {
    'no-raw-color': noRawColor,
    'no-app-imports': noAppImports,
    'focus-visible': focusVisible,
  },
}

export const designSystem = [
  {
    files: ['**/components/ui/**/*.tsx'],
    plugins: { 'netix-design-system': designSystemPlugin },
    rules: {
      'netix-design-system/no-raw-color': 'error',
      'netix-design-system/no-app-imports': 'error',
      'netix-design-system/focus-visible': 'error',
    },
  },
]

export default designSystem
