import { inTurn } from './inTurn'
import { mixerAutomationsChanged } from './mixerAutomationsChanged'
import { oneValueEach } from './oneValueEach'
import { upsertMixerAutomation } from './store/upsertMixerAutomation'
import { endTry } from './try/endTry'
import type { MixerAutomation, MixerAutomationInput } from '../types'

/** Saves an automation; when it is on and its scene or song is on now, the mixer follows at once. A try of it ends first. */
export async function saveMixerAutomation(
  input: MixerAutomationInput,
  id: number | null,
): Promise<MixerAutomation> {
  await inTurn(endTry)
  const saved = upsertMixerAutomation(
    { ...input, values: oneValueEach(input.values) },
    id,
  )
  mixerAutomationsChanged()
  return saved
}
