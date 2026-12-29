import type { WantedValue } from './types'
import { mixValueKey } from '../../../mixing/changes/mixValueKey'
import type { MixerAutomation } from '../../types'
import type { MixerDriver } from '../drivers/types'

/** What the automations that apply set together, by value (the lowest first: a later one wins). */
export async function wantedValues(
  active: MixerAutomation[],
  driver: MixerDriver,
): Promise<Map<string, WantedValue>> {
  const taken = new Set(
    await driver.taken(active.flatMap(({ values }) => values)),
  )
  const wanted = new Map<string, WantedValue>()
  for (const automation of active) {
    for (const value of automation.values) {
      if (!taken.has(value)) continue
      wanted.set(mixValueKey(value.target, value.param), { value, automation })
    }
  }
  return wanted
}

/** Which automation sets a value, and to what. */
export const wantedStamp = ({ value, automation }: WantedValue) =>
  JSON.stringify([automation.id, value.value])
