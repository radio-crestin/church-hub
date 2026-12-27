import { consoleTakes } from './consoleTakes'
import type { MixerDriver } from './types'
import { applyTracked } from '../../../mixing/changes/applyTracked'
import { getMixingStatus } from '../../../mixing/console/consoleConnection'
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
    takes: (value) => consoleTakes(console.kind, value),
    read: readMixValues,
    write: ({ changes, reason, userId }) =>
      applyTracked(
        userId === undefined
          ? { changes, reason, source: 'automation', userRule: true }
          : { changes, reason, source: 'operator', userId },
      ),
  }
}
