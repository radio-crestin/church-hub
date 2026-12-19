import { compile } from 'tailwindcss'
import preflightCss from 'tailwindcss/preflight.css' with { type: 'text' }
import themeCss from 'tailwindcss/theme.css' with { type: 'text' }
import utilitiesCss from 'tailwindcss/utilities.css' with { type: 'text' }

import { TAILWIND_ENTRY } from './tailwindTheme'

const SHEETS: Record<string, string> = {
  'tailwindcss/theme.css': themeCss,
  'tailwindcss/preflight.css': preflightCss,
  'tailwindcss/utilities.css': utilitiesCss,
}

let compiler: ReturnType<typeof compile> | null = null

/** Tailwind compiled once with the token theme, on the first agent-made component. */
export function tailwindCompiler(): ReturnType<typeof compile> {
  compiler ??= compile(TAILWIND_ENTRY, {
    base: '/',
    loadStylesheet: async (id) => {
      const content = SHEETS[id]
      if (content === undefined) throw new Error(`No stylesheet ${id}`)
      return { path: id, base: '/', content }
    },
  })
  return compiler
}
