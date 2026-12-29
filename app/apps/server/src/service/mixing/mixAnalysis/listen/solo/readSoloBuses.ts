import { soloSwitches } from '@church-hub/mixer-osc'

import { loopLookalikes } from './loopLookalikes'
import { readSoloSnapshot, soloRouteOn } from './readSoloRoute'
import { isMuted } from './refuseSoloInUse'
import type { SoloWay } from './soloRoute'
import { getMixingStatus } from '../../../console/consoleConnection'
import { currentListen } from '../../../listen/currentListen'
import { phonesInUse } from '../../../listen/phonesInUse'
import { readSoloState } from '../../../listen/readSoloState'
import { soloedIn } from '../../../listen/soloedIn'
import { soloModelOf } from '../../../listen/soloModelOf'
import { serviceLiveNow } from '../../../measure/live/serviceLiveNow'
import { currentConsole } from '../../../recordings/currentConsole'
import { liveOutputs } from '../../../rooms/outputs/liveOutputs'
import { activeSoloLoop } from '../../../soloLoop/activeSoloLoop'
import { readSoloLoopStatus } from '../../../soloLoop/readSoloLoopStatus'

const HOW: Record<SoloWay, string> = {
  card: 'The console sends its solo bus (Monitor L/R) to this computer by itself: no cable is needed.',
  loop: 'Through the solo loop: the headphones output cabled into inputs of the console.',
}

/** A bus the operator set apart to listen on, by its name. */
const SOLO_BUS_NAME =
  /\b(solo|pfl|afl|cue|listen|phones|headphones|c[aă][sșş]ti)\b/iu

/**
 * The console's solo bus as an agent needs it before it solos anything: whether and how it reaches this computer, what
 * is on it now and who is listening, and the mix buses someone named as solo or headphone buses.
 */
export async function readSoloBuses() {
  const { session, device } = currentConsole()
  const { kind } = session.address
  const [state, snapshot, loop] = await Promise.all([
    readSoloState(session),
    readSoloSnapshot(),
    readSoloLoopStatus(),
  ])
  const route = soloRouteOn(snapshot)
  const setting = (name: string) =>
    state.settings.find((s) => s.address === `/config/solo/${name}`)?.value
  const listening = currentListen()
  const soloed = soloedIn(state, kind)
  const live = serviceLiveNow()
  const outputs = await liveOutputs(
    kind === 'xair' ? 'xair' : 'x32',
    getMixingStatus().console?.model,
    device.consoleId ?? undefined,
  )
  return {
    solo: {
      reachesThisComputer: route.way !== null,
      how: route.way ? HOW[route.way] : route.plan.missing.join(' '),
      ...(route.way && { usb: route.plan.sends.map((send) => send.usb) }),
      loopChannels: activeSoloLoop()?.channels ?? [],
      loopProblems: loop.problems.map((problem) => problem.what),
      soloedNow: soloed,
      ...(listening && { listeningNow: listening.label }),
      muted: isMuted(state),
      levelDb: setting('level') ?? null,
      channelsAre: setting('chmode') ?? null,
      busesAre: setting('busmode') ?? null,
      canSolo: [
        ...new Set(
          soloSwitches(soloModelOf(kind))
            .filter((s) => s.address)
            .map((s) => s.strip.kind),
        ),
      ],
    },
    askFirst: listening !== null || phonesInUse(state, kind).length > 0,
    serviceLive: live,
    /** Mix buses named as one to listen on: audio_listen {bus} hears them without soloing anything. */
    namedSoloBuses: outputs
      .filter(
        (o) =>
          o.group !== 'physical' &&
          o.ref.kind === 'bus' &&
          SOLO_BUS_NAME.test(o.label),
      )
      .map((o) => ({ bus: o.ref.number, label: o.label })),
    looksLikeALoop: route.way === null ? loopLookalikes() : [],
  }
}
