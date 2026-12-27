import type { ConsoleSession } from '../../../console/consoleSession'
import { MixingConflictError } from '../../../console/mixingErrors'
import { readSoloState } from '../../../listen/readSoloState'
import { soloedIn } from '../../../listen/soloedIn'
import type { SoloState } from '../../../listen/types'
import { serviceLiveNow } from '../../../measure/live/serviceLiveNow'

/**
 * The console has one solo bus, and whoever wears its headphones hears it: while they have something soloed, or a
 * service is live, a solo waits for the person's yes. A muted solo bus is refused: there would be nothing to hear.
 */
export async function refuseSoloInUse(
  session: ConsoleSession,
  personAgreed: boolean,
): Promise<SoloState> {
  const state = await readSoloState(session)
  if (isMuted(state)) {
    throw new MixingConflictError(
      'The console’s solo bus is muted (Solo mute, /config/solo/mute): nothing comes through it. Ask the person to turn that off.',
    )
  }
  if (personAgreed) return state
  const soloed = soloedIn(state, session.address.kind)
  const why = [
    ...(serviceLiveNow() ? ['a service is live'] : []),
    ...(soloed.length > 0
      ? [`someone has ${soloed.join(', ')} soloed on the headphones`]
      : []),
  ]
  if (why.length === 0) return state
  throw new MixingConflictError(
    `Not soloed: ${why.join(' and ')}, and a solo changes what the headphones play for these seconds. Ask the person first (ask_user); when they say yes, call again with personAgreed: true.`,
  )
}

export const isMuted = (state: SoloState) =>
  state.settings.some(
    (s) => s.address === '/config/solo/mute' && s.value === 'ON',
  )
