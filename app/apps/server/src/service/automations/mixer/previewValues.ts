import { mixerFor } from './drivers/mixerFor'
import type { MixerDriver } from './drivers/types'
import { sameValue } from './step/sameValue'
import type { MixerRef, MixerTag } from '../../mixing/mixers/types'
import type { MixValue } from '../../mixing/types'
import type { RunChange } from '../types'

export interface MixPreview {
  mixer: MixerTag
  /** Each value the mixer has, from what it is now to what it would be. */
  values: (RunChange & { changes: boolean })[]
}

/** The values a mixer has, each with what it is now. */
export async function compareValues(
  driver: MixerDriver,
  values: MixValue[],
): Promise<MixPreview['values']> {
  const taken = await driver.taken(values)
  const now = await driver.read(taken)
  return taken.map(({ target, param, value, setting }, i) => {
    const before = now[i] ?? null
    return {
      target,
      param,
      ...(setting && { setting }),
      before,
      after: value,
      changes: !sameValue(before, value),
    }
  })
}

/** What setting these values would change on the mixer; nothing is written. */
export async function previewValues(
  mixer: MixerRef | null,
  values: MixValue[],
): Promise<MixPreview> {
  const driver = mixerFor(mixer)
  return { mixer: driver.mixer, values: await compareValues(driver, values) }
}
