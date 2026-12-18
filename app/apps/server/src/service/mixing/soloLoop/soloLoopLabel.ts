import { soloLoopChannels } from './soloLoopChannels'
import type { SoloLoop } from './types'

/** "Ch 13-14", "Ch 13", "Ch 3 and 9"; "" without a loop. */
export function soloLoopLabel(loop: SoloLoop | undefined): string {
  const chs = soloLoopChannels(loop)
  if (chs.length === 0) return ''
  const [first, second] = chs
  return chs.length === 2 && second === (first as number) + 1
    ? `Ch ${first}-${second}`
    : `Ch ${chs.join(' and ')}`
}
