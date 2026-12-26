import { normalizeColor } from './normalizeColor'
import { DEFAULT_HIGHLIGHT_COLOR } from './types'

/** A highlight's colour (normalizeColor), else the default one. */
export function normalizeHighlightColor(color: string): string {
  return normalizeColor(color) ?? DEFAULT_HIGHLIGHT_COLOR
}
