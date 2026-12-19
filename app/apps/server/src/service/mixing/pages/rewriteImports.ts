import { MixingInputError } from '../console/mixingErrors'

/** The global each module a page may import is inlined as (Preact stands in for React). */
const GLOBALS: Record<string, string> = {
  react: 'React',
  'react-dom': 'ReactDOM',
  'react-dom/client': 'ReactDOM',
}

/**
 * `import A, { b as c } from "react"` → `const A = React; const { b: c } = React;`
 * on transpiled code (double quotes, one import per line). Any other module
 * is refused: a page has no network.
 */
export function rewriteImports(code: string): string {
  return code.replace(
    /^import\s+(?:([\s\S]*?)\s+from\s+)?"([^"]+)";?[ \t]*$/gm,
    (_all, clause: string | undefined, from: string) => {
      const global = GLOBALS[from]
      if (!global) {
        throw new MixingInputError(
          `A page can import only react and react-dom (Preact, inlined: a page has no network); "${from}" isn't there: write it in the page, or pass its output as data.`,
        )
      }
      if (!clause) return ''
      const parts: string[] = []
      const named = /\{([\s\S]*)\}/.exec(clause)
      const rest = clause
        .replace(/\{[\s\S]*\}/, '')
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
      for (const part of rest) {
        const name = /^\*\s+as\s+([\w$]+)$/.exec(part)?.[1] ?? part
        // `import React from 'react'` names the global itself: nothing to bind.
        if (name !== global) parts.push(`const ${name} = ${global};`)
      }
      const names = (named?.[1] ?? '')
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean)
        .map((name) => name.replace(/^([\w$]+)\s+as\s+([\w$]+)$/, '$1: $2'))
      if (names.length) parts.push(`const { ${names.join(', ')} } = ${global};`)
      return parts.join(' ')
    },
  )
}
