import type { MapHighlight } from '../types'

/** Whether a highlight touches this strip (`channel:3`): the strip itself, or one of its sends. */
export function isStripMapped(
  highlight: MapHighlight | null,
  stripKey: string,
): boolean {
  if (!highlight || highlight.status === 'dismissed') return false
  const [kind, number] = stripKey.split(':')
  return highlight.controls.some(
    ({ key }) =>
      key === stripKey ||
      (kind === 'channel' && key.startsWith(`send:${number}:`)),
  )
}
