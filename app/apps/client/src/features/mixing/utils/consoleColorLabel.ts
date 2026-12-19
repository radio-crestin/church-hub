import type { TFunction } from 'i18next'

import { parseConsoleColor } from './consoleColors'

/** A scribble strip's colour token in words: `RDi` → "Red, inverted". */
export function consoleColorLabel(token: string, t: TFunction): string {
  const { color, inverted } = parseConsoleColor(token)
  const named = t(`mixing:detail.setup.colors.${color}`)
  return inverted ? t('mixing:detail.setup.inverted', { color: named }) : named
}
