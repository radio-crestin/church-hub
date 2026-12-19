import { readRouting } from './readRouting'
import { routingClaims } from './routingClaims'
import { soloLoopRefusals } from './soloLoopRefusals'
import type { RoutingChange } from './types'
import { MixingConflictError } from '../console/mixingErrors'
import { holderText } from '../hostfx/plan/holderText'
import { type PlanText, text } from '../planText/planText'
import { currentConsole } from '../recordings/currentConsole'

/**
 * Refuses a playback's routing before anything is written when another holder needs it as it is: a Host FX slot or a
 * monitor that requires one of the values differently, one already playing into the same USB returns, or the solo
 * loop on a channel it would switch to USB. The refusal names each holder (409 `data.text`).
 */
export async function refuseHeldRouting(
  changes: RoutingChange[],
  channels: number[],
): Promise<void> {
  const { session, key } = currentConsole()
  const claims = routingClaims(key, await readRouting(session))
  const english: string[] = []
  const texts: PlanText[] = []
  for (const claim of claims) {
    const holder = holderText(claim)
    for (const { address, value } of changes) {
      const theirs = claim.requires[address]
      if (theirs === undefined || String(theirs) === String(value)) continue
      english.push(`${address}: ${claim.name} needs ${theirs}`)
      texts.push(
        text('conflict.needsOther', { address, holder, theirs, value }),
      )
    }
    const shared = channels.filter((c) => claim.engine.outputs.includes(c))
    if (shared.length) {
      english.push(`${claim.name} already plays into USB ${shared.join(', ')}`)
      texts.push(
        text('conflict.playsInto', { holder, list: shared.join(', ') }),
      )
    }
  }
  const loop = soloLoopRefusals(changes)
  if (loop.channels.length) {
    english.push(
      `Ch ${loop.channels.join(', ')} is the solo loop: playing its USB return leaves nothing listening to the phones`,
    )
    texts.push(...loop.texts)
  }
  if (texts.length === 0) return
  throw new MixingConflictError(
    `Not played: ${english.join('; ')}.`,
    text('busy.routingHeld', { list: texts }),
  )
}
