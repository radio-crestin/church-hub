import { soloedIn } from './soloedIn'
import type { SoloState } from './types'
import { MixingConflictError } from '../console/mixingErrors'
import { serviceLiveNow } from '../measure/live/serviceLiveNow'
import type { ConsoleKind } from '../types'

/** Why what the headphones play isn't an agent's to change without asking; empty when nobody needs them now. `own`: the strip its own listen soloed. */
export function phonesInUse(
  state: SoloState,
  kind: ConsoleKind,
  own?: string,
): string[] {
  const soloed = soloedIn(state, kind).filter((label) => label !== own)
  return [
    ...(serviceLiveNow() ? ['a service is live'] : []),
    ...(soloed.length > 0
      ? [`someone has ${soloed.join(', ')} soloed on the headphones`]
      : []),
  ]
}

/** The refusal an agent gets until the person said yes; `again` is the argument that says so. */
export const askFirst = (why: string[], again = 'personAgreed: true') =>
  new MixingConflictError(
    `Not done: ${why.join(' and ')}, and this changes what the headphones play. Ask the person first (ask_user); when they say yes, call again with ${again}.`,
  )
