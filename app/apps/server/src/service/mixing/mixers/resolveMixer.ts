import { activeMixer } from './activeMixer'
import { mixerTag } from './consoleTag'
import type { MixerRef, MixerTag } from './types'
import { MixingInputError } from '../console/mixingErrors'

/**
 * The mixer a call acts on: the one named, else the chosen console. A
 * console other than the chosen one is refused: one console is connected at
 * a time, so pick it first (the mixer picker, osc_connect_device).
 */
export function resolveMixer(ref?: MixerRef | null): MixerTag {
  const active = activeMixer()
  if (!ref || ref.kind === 'console') {
    if (!active) {
      throw new MixingInputError(
        'No console is chosen: connect one first (osc_connect_device).',
        'noConsole',
      )
    }
    if (ref && ref.id !== active.id) {
      const named = mixerTag('console', ref.id)
      throw new MixingInputError(
        `${named?.name ?? 'That console'} is not the connected console: pick it first.`,
        'mixerNotConnected',
      )
    }
    return active
  }
  const virtual = mixerTag('virtual', ref.id)
  if (!virtual) throw new MixingInputError('No such mixer')
  return virtual
}
