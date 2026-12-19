import { activeMixer } from './activeMixer'
import { resolveMixer } from './resolveMixer'
import type { MixerRef, MixerTag } from './types'
import { MixingInputError } from '../console/mixingErrors'

/**
 * The console a mix change goes to: the one named, else the chosen one
 * (null with none chosen: applyMix then says it isn't connected). A mix
 * change is a console parameter, so the virtual mixer is refused: its
 * settings have their own tools (Host FX, the broadcast mix).
 */
export function consoleMixer(ref?: MixerRef): MixerTag | null {
  if (!ref) return activeMixer()
  if (ref.kind === 'virtual') {
    throw new MixingInputError(
      "These are the console's parameters: the virtual mixer's settings have their own tools (hostfx_*).",
    )
  }
  return resolveMixer(ref)
}
