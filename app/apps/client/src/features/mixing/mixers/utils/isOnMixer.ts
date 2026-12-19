import type { MixChange } from '../../types'

/**
 * Made on this mixer, or before any mixer was named (an older log): an undo
 * writes it back there. The virtual mixer's Host FX: while the console its
 * slot is on is the connected one. The broadcast mix: always, as it runs on
 * this computer whatever console is connected.
 */
export function isOnMixer(change: MixChange, mixerId: string | null) {
  const { target } = change.change
  if (target.kind === 'hostfx') return target.console === mixerId
  if (target.kind === 'broadcast') return true
  return change.mixer === null || change.mixer.id === mixerId
}
