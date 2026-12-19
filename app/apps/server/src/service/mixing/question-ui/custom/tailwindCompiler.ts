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

/**
 * A fresh Tailwind compiler with the token theme, for one component: a
 * compiler's build() keeps every class it has seen, so a shared one would
 * grow without end and hand each frame the CSS of every earlier one.
 * About 5 ms once warm.
 */
export function tailwindCompiler(): ReturnType<typeof compile> {
  return compile(TAILWIND_ENTRY, {
    base: '/',
    loadStylesheet: async (id) => {
      const content = SHEETS[id]
      if (content === undefined) throw new Error(`No stylesheet ${id}`)
      return { path: id, base: '/', content }
    },
  })
}
