import { HIGHLIGHT_TTL_MS, mapState } from './mapState'
import type { MapHighlight } from './types'

/** The highlight on screen now, or null (none, or older than ten minutes). */
export function readHighlight(): MapHighlight | null {
  const current = mapState.current
  if (current && Date.now() - current.at > HIGHLIGHT_TTL_MS) {
    mapState.current = null
  }
  return mapState.current
}
