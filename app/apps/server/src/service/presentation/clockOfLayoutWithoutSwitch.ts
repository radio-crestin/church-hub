import type { ContentType } from './types'

/**
 * The clock switch of a saved layout that has none: the clock between items
 * only, as the factory design drew it before it showed the clock with content
 * too, so a newer factory default never turns a saved design's clock on.
 */
export function clockOfLayoutWithoutSwitch(kind: ContentType) {
  return { clockEnabled: kind === 'empty' }
}
