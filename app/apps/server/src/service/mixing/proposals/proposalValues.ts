import { MixingInputError } from '../console/mixingErrors'
import {
  HOST_FX_KEY,
  hostFxProposalValue,
} from '../hostfx/changes/hostFxProposalValue'
import type { MixValueInput } from '../mcp/schemas'
import { toMixValues } from '../mcp/toMixValues'
import { VIRTUAL_MIXER } from '../mixers/consoleTag'
import type { MixerRef } from '../mixers/types'
import type { MixValue } from '../types'

/**
 * An agent's proposed values and the mixer they are for: Host FX values
 * (`hostfx:` targets) are the virtual mixer's, named or not; the console's
 * go to a console. One proposal is for one mixer.
 */
export function proposalValues(
  changes: MixValueInput[],
  mixer?: MixerRef,
): { changes: MixValue[]; mixer?: MixerRef } {
  const hostFx = changes.filter((c) => c.target.startsWith(HOST_FX_KEY))
  const virtual = mixer?.kind === 'virtual'
  if (hostFx.length === 0 && !virtual) {
    return { changes: toMixValues(changes), mixer }
  }
  if (hostFx.length !== changes.length || (mixer && !virtual)) {
    throw new MixingInputError(
      "A proposal is for one mixer: the virtual mixer's Host FX values (hostfx:<slotId>:<effectId>) go in a proposal of their own, the console's in another.",
    )
  }
  return { changes: hostFx.map(hostFxProposalValue), mixer: VIRTUAL_MIXER }
}
