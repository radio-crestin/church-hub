import { cachedUiFrame, cacheUiFrame } from './customUiCache'
import { renderUiFrame } from './renderUiFrame'
import { tailwindCss } from './tailwindCss'
import { compileComponent } from '../../pages/compileComponent'

export interface CompiledCustomUi {
  /** sha-256 of the title, source and data: the frame's key for app_ui_html. */
  hash: string
  /** className classes that make no CSS (palette colours, typos), for the agent to fix. */
  unknownClasses: string[]
}

/**
 * An agent-made component (TSX + Tailwind) compiled into its frame's HTML
 * and cached by hash; the same component again costs nothing. Throws
 * MixingInputError, with the line, when the TSX doesn't compile.
 */
export async function compileCustomUi(ui: {
  title: string
  tsx: string
  data?: unknown
}): Promise<CompiledCustomUi> {
  const hash = new Bun.CryptoHasher('sha256')
    .update(JSON.stringify([ui.title, ui.tsx, ui.data ?? null]))
    .digest('hex')
  const { css, unknownClasses } = await tailwindCss(ui.tsx)
  if (cachedUiFrame(hash) === undefined) {
    const component = compileComponent(ui.tsx)
    cacheUiFrame(
      hash,
      renderUiFrame({ title: ui.title, component, css, data: ui.data }),
    )
  }
  return { hash, unknownClasses }
}
