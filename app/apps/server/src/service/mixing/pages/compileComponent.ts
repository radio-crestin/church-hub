import { rewriteImports } from './rewriteImports'
import { transpileJsx } from './transpileJsx'
import { MixingInputError } from '../console/mixingErrors'

/**
 * A page's component (`export default function App({ data })`, or a
 * function named App) as a script expression that evaluates to it.
 */
export function compileComponent(jsx: string): string {
  let code = rewriteImports(transpileJsx(jsx))
  let component: string | null = null
  code = code.replace(
    /^export\s+default\s+(?:(function|class)\s+([\w$]+))?/m,
    (_all, kind: string | undefined, name: string | undefined) => {
      if (kind && name) {
        component = name
        return `${kind} ${name}`
      }
      component = '__pageDefault'
      return 'const __pageDefault = '
    },
  )
  code = code.replace(
    /^export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/gm,
    '',
  )
  if (/^export\b/m.test(code)) {
    throw new MixingInputError(
      'A page exports only its component (export default).',
    )
  }
  if (!component) {
    if (!/\b(?:function|class|const|let|var)\s+App\b/.test(code)) {
      throw new MixingInputError(
        'A page needs a component: `export default function App({ data }) { … }`, or a function named App.',
      )
    }
    component = 'App'
  }
  return `(() => {\n${code}\nreturn ${component};\n})()`
}
