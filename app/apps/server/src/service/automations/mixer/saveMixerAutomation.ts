import { inTurn } from './inTurn'
import { mixerAutomationsChanged } from './mixerAutomationsChanged'
import { oneValueEach } from './oneValueEach'
import { readMixerAutomation } from './store/readMixerAutomations'
import { upsertMixerAutomation } from './store/upsertMixerAutomation'
import { endTry } from './try/endTry'
import { withModels } from './withModels'
import { mixValueKey } from '../../mixing/changes/mixValueKey'
import type { MixValue } from '../../mixing/types'
import type { MixerAutomation, MixerAutomationInput } from '../types'

const keyOf = ({ target, param }: MixValue) => mixValueKey(target, param)

/** A value saved again as it was is still of the model it was chosen for, whatever is loaded now. */
function keepModels(values: MixValue[], id: number | null): MixValue[] {
  const saved = id === null ? null : readMixerAutomation(id)
  if (!saved) return values
  const before = new Map(saved.values.map((one) => [keyOf(one), one]))
  return values.map((value) => {
    const same = before.get(keyOf(value))
    return value.setting || !same?.setting || same.value !== value.value
      ? value
      : { ...value, setting: same.setting }
  })
}

/** Saves an automation; when it is on and its scene or song is on now, the mixer follows at once. A try of it ends first. */
export async function saveMixerAutomation(
  input: MixerAutomationInput,
  id: number | null,
): Promise<MixerAutomation> {
  await inTurn(endTry)
  const saved = upsertMixerAutomation(
    {
      ...input,
      values: await withModels(
        keepModels(oneValueEach(input.values), id),
        input.mixer,
      ),
    },
    id,
  )
  mixerAutomationsChanged()
  return saved
}
