import {
  readSoloSnapshot,
  soloRouteAddresses,
  soloRouteOn,
} from './readSoloRoute'
import { refuseSoloInUse } from './refuseSoloInUse'
import { soloLabel } from './soloLabel'
import type { SoloRoute } from './soloRoute'
import { withSolo } from './withSolo'
import type { Permission } from '../../../../users'
import { MixingConflictError } from '../../../console/mixingErrors'
import { mixerFamily } from '../../../family/mixerFamily'
import { activeConsoleId } from '../../../hostfx/slots/activeConsoleId'
import { listenModeAddress } from '../../../listen/listenModeAddress'
import { soloSwitchOfStrip } from '../../../listen/soloSwitchOfStrip'
import type { ListenMode, SoloState } from '../../../listen/types'
import { currentConsole } from '../../../recordings/currentConsole'
import { activeRecordings } from '../../../recordings/recorder/activeRecordings'
import { channelNamesNow } from '../../../recordings/recorder/channelNamesNow'
import { pickAudioDevice } from '../../../recordings/recorder/pickAudioDevice'
import { readSoloLoopStatus } from '../../../soloLoop/readSoloLoopStatus'
import type { MixWriter } from '../../../tools/types'
import { nothingToListenTo } from '../nothingToListenTo'
import { type Listened, takeListen } from '../takeListen'
import type { PlannedListen } from '../types'

export interface SoloListen {
  /** The strip as the console names it: "ch/05", "dca/2". */
  strip: string
  mode: ListenMode | null
  seconds: number
  audioDevice?: string
  personAgreed: boolean
}

export interface SoloCaller {
  writer: MixWriter
  userId: number | null
  agent: string | null
  permissions: readonly Permission[]
  signal?: AbortSignal
}

/** What a level taken from the solo bus is and isn't worth. */
const LEVEL_NOTE =
  'The solo bus has its own level: judge tone, noise and timing from it, and loudness from the console’s meters.'
/** A solo level this low leaves little to hear. */
const QUIET_DB = -40

/**
 * One strip as the operator's headphones have it when they solo it: the strip soloed alone, the solo bus taken over
 * USB (soloRoute), then the solos and the USB put back. It gives what no send can: a DCA's group, an effect's return, a channel
 * no output carries. The hall and the stream hear no difference; the headphones play the strip for those seconds.
 */
export async function captureSolo(
  id: string,
  { strip, mode, seconds, audioDevice, personAgreed }: SoloListen,
  { writer, userId, agent, permissions, signal }: SoloCaller,
  starting: (labels: string[]) => void,
): Promise<Listened> {
  const { session, key } = currentConsole()
  const sw = soloSwitchOfStrip(session.address.kind, strip)
  const recording = [...activeRecordings.values()].some(
    (r) => r.consoleKey === key,
  )
  if (recording) {
    throw new MixingConflictError(
      'Not soloed: a recording runs, and it has each channel on its own already. Listen to the channel instead ({channel}).',
    )
  }
  const state = await refuseSoloInUse(session, personAgreed)
  const { problems } = await readSoloLoopStatus()
  const danger = problems.filter((p) => p.severity === 'danger')
  if (danger.length > 0) {
    throw new MixingConflictError(
      `Not soloed: the solo loop isn't safe. ${danger.map((p) => p.what).join(' ')} Fix it first, with the person.`,
    )
  }
  const card = await pickAudioDevice(
    session.address.kind,
    key,
    'input',
    audioDevice,
  )
  const heardAs =
    mode ?? modeOf(state, listenModeAddress(sw, session.address.kind))
  const label = soloLabel(sw, channelNamesNow())
  const channel = sw.strip.kind === 'channel' ? sw.strip.number : undefined
  const asStrip = ({ plan }: SoloRoute): PlannedListen => {
    // A channel before its fader is the same on both sides: one track of it is enough.
    const sends =
      channel !== undefined && heardAs === 'pfl'
        ? plan.sends.slice(0, 1)
        : plan.sends
    return {
      ...plan,
      sends: sends.map((send, i) => ({
        ...send,
        label: sends.length > 1 ? `${label} (${i ? 'right' : 'left'})` : label,
        point:
          channel === undefined
            ? 'mix'
            : heardAs === 'afl'
              ? 'post-fader'
              : 'pre-fader',
        channel,
        want: { ...send.want, label, solo: heardAs ?? 'as-set' },
      })),
    }
  }
  const first = soloRouteOn(await readSoloSnapshot(), card.channels)
  if (first.way === null) throw nothingToListenTo(first.plan.missing)
  const taken = await takeListen(id, {
    consoleId: activeConsoleId(),
    card,
    seconds,
    extra: soloRouteAddresses(mixerFamily(session.address.kind)),
    first: asStrip(first),
    planOn: (snapshot) => asStrip(soloRouteOn(snapshot, card.channels)),
    writer,
    signal,
    starting,
    during: (run, warnings) =>
      withSolo(
        { strip, mode, userId, agent, permissions, personAgreed },
        run,
        warnings,
      ),
  })
  const level = state.settings.find(
    (s) => s.address === '/config/solo/level',
  )?.value
  return {
    ...taken,
    warnings: [
      ...taken.warnings,
      LEVEL_NOTE,
      ...(typeof level === 'number' && level < QUIET_DB
        ? [
            `The console's solo level is down at ${level} dB: if nothing comes, ask the person to raise it.`,
          ]
        : []),
    ],
  }
}

const modeOf = (
  state: SoloState,
  address: string | null,
): ListenMode | null => {
  const value = state.settings.find((s) => s.address === address)?.value
  return value === 'AFL' ? 'afl' : value === 'PFL' ? 'pfl' : null
}
