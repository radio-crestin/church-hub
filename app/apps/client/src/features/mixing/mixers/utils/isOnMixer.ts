import type { MixChange } from '../../types'

/**
 * Made on this mixer, or before any mixer was named (an older log): an undo
 * writes it back there. The virtual mixer's Host FX: while the console its
 * slot is on is the connected one. A virtual mixer's sound and a mixer's own
 * settings: always, as they are on this computer whatever console is connected.
 */
export function isOnMixer(change: MixChange, mixerId: string | null) {
  const { target } = change.change
  if (target.kind === 'hostfx') return target.console === mixerId
  if (target.kind === 'broadcast' || target.kind === 'mixer') return true
  return change.mixer === null || change.mixer.id === mixerId
}
