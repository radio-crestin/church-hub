import { keptSends } from './keptSends'
import { listenWants } from './listenWants'
import { nothingToListenTo } from './nothingToListenTo'
import { planX32Listen } from './planX32Listen'
import { planXairListen } from './planXairListen'
import { type Listened, labelsOf, takeListen, tracksOf } from './takeListen'
import type { ListenSource, ListenWant } from './types'
import { getMixingStatus } from '../../console/consoleConnection'
import { hostFxExtraAddresses } from '../../hostfx/plan/hostFxExtraAddresses'
import { activeConsoleId } from '../../hostfx/slots/activeConsoleId'
import { readConsoleRouting } from '../../hostfx/slots/readConsoleRouting'
import { serviceLiveNow } from '../../measure/live/serviceLiveNow'
import { currentConsole } from '../../recordings/currentConsole'
import { activeRecordings } from '../../recordings/recorder/activeRecordings'
import { channelNamesNow } from '../../recordings/recorder/channelNamesNow'
import { pickAudioDevice } from '../../recordings/recorder/pickAudioDevice'
import { liveOutputs } from '../../rooms/outputs/liveOutputs'
import { requireRoom } from '../../rooms/requireRoom'
import { routingKindOf } from '../../routing/routingKindOf'
import type { RoutingSnapshot } from '../../routing/types'
import type { MixWriter } from '../../tools/types'
import { captureFromRecording } from '../captureFromRecording'
import { tapClaims } from '../taps/tapClaims'
import { x32TapAddresses } from '../taps/x32TapAddresses'
import { usbSends } from '../usbSends'

export interface ListenInput {
  sources: ListenSource[]
  seconds: number
  audioDevice?: string
  /** A proposals-only session: only what is on USB already, nothing set. */
  asRouted: boolean
}

/**
 * The console's channels, mixes and speakers' feeds as they are on their own, one track each. What a USB send carries
 * already is taken as it is (from a running recording's own files, while one runs); the rest is brought by setting
 * what the computer gets for the listen's seconds and putting it back, also when it is stopped, fails, or Church Hub
 * stops (restoreListeningOnConnect); a recording or playback that starts ends it. No output, fader or solo is touched,
 * so the hall, the stream and the operator's headphones hear no difference (captureSolo is the one that solos).
 */
export async function captureSources(
  id: string,
  input: ListenInput,
  writer: MixWriter,
  signal?: AbortSignal,
  starting: (labels: string[]) => void = () => {},
): Promise<Listened> {
  const { session, key, device } = currentConsole()
  const kind = routingKindOf(session.address.kind)
  const names = channelNamesNow()
  const wants = await wantsOf(input.sources, device.consoleId, names)
  const recording = [...activeRecordings.values()].find(
    (r) => r.consoleKey === key,
  )
  const card = recording
    ? null
    : await pickAudioDevice(
        session.address.kind,
        key,
        'input',
        input.audioDevice,
      )
  const count = card?.channels ?? (kind === 'xair' ? 18 : 32)
  const consoleId = activeConsoleId()
  const extra = kind === 'xair' ? [] : x32TapAddresses()
  const planOn = (snapshot: RoutingSnapshot, asRouted: boolean) => {
    const sends = usbSends(snapshot, count, names)
    const kept = asRouted
      ? new Set(sends.map((send) => send.usb))
      : keptSends(
          snapshot,
          sends,
          tapClaims(consoleId, snapshot),
          names,
          serviceLiveNow(),
        )
    return kind === 'xair'
      ? planXairListen(snapshot, sends, wants, kept, names)
      : planX32Listen(snapshot, wants, kept)
  }

  const now = await readConsoleRouting((k) => [
    ...hostFxExtraAddresses(k),
    ...extra,
  ])
  const first = planOn(now, input.asRouted || recording !== undefined)
  if (recording) {
    if (first.sends.length === 0) throw nothingToListenTo(first.missing)
    starting(labelsOf(first.sends))
    const { sends, wants: heard } = tracksOf(first)
    const taken = await captureFromRecording(
      recording.id,
      sends,
      input.seconds,
      signal,
    )
    const recorded = new Set(taken.tracks.map((t) => t.usb))
    const missing = sends
      .filter((send) => !recorded.has(send.usb))
      .map(
        (send) =>
          `${send.label} isn't in the running recording, and a listen changes nothing while one runs.`,
      )
    if (taken.tracks.length === 0)
      throw nothingToListenTo([...first.missing, ...missing])
    return {
      ...taken,
      wants: heard.filter((_, i) => recorded.has(sends[i]?.usb as number)),
      missing: [...first.missing, ...missing],
      warnings: [],
      routed: false,
    }
  }

  return takeListen(id, {
    consoleId,
    card: card as NonNullable<typeof card>,
    seconds: input.seconds,
    extra,
    first,
    planOn: (snapshot) => planOn(snapshot, false),
    writer,
    signal,
    starting,
  })
}

/** What was asked, against what the console and the room are now. */
async function wantsOf(
  sources: ListenSource[],
  consoleId: string | null,
  names: Record<string, string>,
): Promise<ListenWant[]> {
  const { session } = currentConsole()
  const family = session.address.kind === 'xair' ? 'xair' : 'x32'
  const context = {
    family,
    consoleId: consoleId ?? undefined,
    names,
    outputs: await liveOutputs(
      family,
      getMixingStatus().console?.model,
      consoleId ?? undefined,
    ),
    room: requireRoom(),
  } as const
  return sources.flatMap((source) => listenWants(source, context))
}
