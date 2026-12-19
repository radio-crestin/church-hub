import { MixingInputError } from '../console/mixingErrors'
import { activeMixer } from '../mixers/activeMixer'
import { mixerTag } from '../mixers/consoleTag'
import type { MixerRef, MixerTag } from '../mixers/types'

/**
 * The mixer a proposal is for: the one named (a saved console, connected or
 * not, or the virtual mixer), else the chosen console.
 */
export function proposalTarget(ref?: MixerRef): MixerTag {
  if (!ref) {
    const active = activeMixer()
    if (!active) {
      throw new MixingInputError(
        'No console is chosen: name the mixer the proposal is for (list_mixers).',
        'noConsole',
      )
    }
    return active
  }
  const tag = mixerTag(ref.kind, ref.id)
  if (!tag || (tag.kind === 'console' && tag.name === null)) {
    throw new MixingInputError('No such mixer (list_mixers names them)')
  }
  return tag
}
