import type { ConsoleSession } from '../../../console/consoleSession'
import { MixingConflictError } from '../../../console/mixingErrors'
import { askFirst, phonesInUse } from '../../../listen/phonesInUse'
import { readSoloState } from '../../../listen/readSoloState'
import type { SoloState } from '../../../listen/types'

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
  const why = phonesInUse(state, session.address.kind)
  if (why.length > 0) throw askFirst(why)
  return state
}

export const isMuted = (state: SoloState) =>
  state.settings.some(
    (s) => s.address === '/config/solo/mute' && s.value === 'ON',
  )
