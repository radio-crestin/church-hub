import { consoleTakes } from './consoleTakes'
import type { MixerDriver } from './types'
import { applyTracked } from '../../../mixing/changes/applyTracked'
import { getMixingStatus } from '../../../mixing/console/consoleConnection'
import { heldValues } from '../../../mixing/console/heldValues'
import { readMixValues } from '../../../mixing/console/readMixValues'
import { activeMixer } from '../../../mixing/mixers/activeMixer'

/**
 * The connected console; null when none answers. What an automation sets is
 * what a person saved (`userRule`): the protected-strip and step limits don't
 * apply, the rate limit does.
 */
export function consoleDriver(): MixerDriver | null {
  const { state, console } = getMixingStatus()
  const mixer = activeMixer()
  if (state !== 'connected' || !console || !mixer) return null
  return {
    mixer,
    taken: (values) =>
      heldValues(values.filter((value) => consoleTakes(console.kind, value))),
    read: async (values) => {
      // A setting of a model that isn't loaded has no value now.
      const held = await heldValues(values)
      const now = await readMixValues(held)
      return values.map((value) => now[held.indexOf(value)] ?? null)
    },
    write: ({ changes, reason, userId }) =>
      applyTracked(
        userId === undefined
          ? { changes, reason, source: 'automation', userRule: true }
          : { changes, reason, source: 'operator', userId },
      ),
  }
}
