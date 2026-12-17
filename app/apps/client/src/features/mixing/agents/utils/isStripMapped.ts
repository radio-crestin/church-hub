import type { MapHighlight } from '../types'

/**
 * Whether a highlight is about to touch this strip (`channel:3`): the strip
 * itself, or one of its sends. Once applied or dismissed, it touches nothing more.
 */
export function isStripMapped(
  highlight: MapHighlight | null,
  stripKey: string,
): boolean {
  if (
    !highlight ||
    highlight.status === 'applied' ||
    highlight.status === 'dismissed'
  )
    return false
  const [kind, number] = stripKey.split(':')
  return highlight.controls.some(
    ({ key }) =>
      key === stripKey ||
      (kind === 'channel' && key.startsWith(`send:${number}:`)),
  )
}
