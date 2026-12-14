import type { MixLock, MixStrip } from '../types'

/** Whether a lock holds this strip's own fader or mute (not one of its sends). */
export function isStripLock(lock: MixLock, strip: MixStrip): boolean {
  const { target } = lock
  if (target.kind === 'send') return false
  if (target.kind === 'main') return strip.kind === 'main'
  return target.kind === strip.kind && target.number === strip.number
}
