import { setTimeout as sleep } from 'node:timers/promises'

import { endableListen } from './endListening'
import { keptSends } from './keptSends'
import { listenWants } from './listenWants'
import { planX32Listen } from './planX32Listen'
import { planXairListen } from './planXairListen'
import type { ListenSource, ListenWant, PlannedListen } from './types'
import { getMixingStatus } from '../../console/consoleConnection'
import { MixingConflictError } from '../../console/mixingErrors'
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
import { captureFromUsb } from '../captureFromUsb'
import { restoreTaps } from '../taps/restoreTaps'
import { setListeningRouting } from '../taps/setListeningRouting'
import { tapClaims } from '../taps/tapClaims'
import { x32TapAddresses } from '../taps/x32TapAddresses'
import type { Capture, UsbSend } from '../types'
import { usbSends } from '../usbSends'

/** After a send is set, the sound still on its way through the USB is the old one. */
const SETTLE_MS = 150

export interface ListenInput {
  sources: ListenSource[]
  seconds: number
  audioDevice?: string
  /** A proposals-only session: only what is on USB already, nothing set. */
  asRouted: boolean
}

export type Listened = Omit<Capture, 'id' | 'consoleKey' | 'createdAt'> & {
  /** What each track is, in the order of the tracks. */
  wants: ListenWant[]
  /** A USB send or card block was set for the listen, and put back. */
  routed: boolean
}

/**
 * The console's channels, mixes and speakers' feeds as they are on their own, one track each. What a USB send carries
 * already is taken as it is (from a running recording's own files, while one runs); the rest is brought by setting
 * what the computer gets for the listen's seconds and putting it back, also when it is stopped, fails, or Church Hub
 * stops (restoreListeningOnConnect); a recording or playback that starts ends it. No output, fader or solo is touched, so the hall, the stream and the operator's
 * headphones hear no difference.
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
    refuseNothing(first)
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
    if (taken.tracks.length === 0) throw nothing([...first.missing, ...missing])
    return {
      ...taken,
      wants: heard.filter((_, i) => recorded.has(sends[i]?.usb as number)),
      missing: [...first.missing, ...missing],
      warnings: [],
      routed: false,
    }
  }

  refuseNothing(first)
  const usb = card as NonNullable<typeof card>
  if (first.changes.length === 0) {
    starting(labelsOf(first.sends))
    const { sends, wants: heard } = tracksOf(first)
    const taken = await captureFromUsb(id, usb, sends, input.seconds, signal)
    return {
      ...taken,
      wants: heard,
      missing: first.missing,
      warnings: [],
      routed: false,
    }
  }
  return endableListen(signal, async (stop) => {
    const plan = await setListeningRouting({
      consoleId,
      label: `Listening to ${labelsOf(first.sends).join(', ')}`,
      extra,
      plan: (snapshot) => planOn(snapshot, false),
      writer,
      unpaced: true,
    })
    const { sends, wants: heard } = tracksOf(plan)
    const warnings: string[] = []
    let taken: Awaited<ReturnType<typeof captureFromUsb>>
    try {
      refuseNothing(plan)
      starting(labelsOf(plan.sends))
      await sleep(SETTLE_MS)
      taken = await captureFromUsb(id, usb, sends, input.seconds, stop)
    } finally {
      const { restored } = await restoreTaps(consoleId, writer)
      const left = restored.filter((r) => !r.verified)
      if (left.length) {
        warnings.push(
          `What the computer gets didn't all go back: ${left.map((r) => `${r.address} (${r.error})`).join(', ')}. usb_routing_restore puts it back.`,
        )
      }
    }
    if (stop.aborted) warnings.push('It was stopped early.')
    return {
      ...taken,
      wants: heard,
      missing: plan.missing,
      warnings,
      routed: true,
    }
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

/** One track per USB send: two things asked for that are the same sound (a bus, and the speaker on it) share it. */
function tracksOf(plan: PlannedListen): {
  sends: UsbSend[]
  wants: ListenWant[]
} {
  const bySend = new Map<number, { send: UsbSend; want: ListenWant }>()
  for (const { want, ...send } of plan.sends) {
    const same = bySend.get(send.usb)
    if (!same) bySend.set(send.usb, { send, want })
    else if (want.goesTo && !same.want.goesTo)
      same.want = { ...same.want, goesTo: want.goesTo }
  }
  const tracks = [...bySend.values()]
  return { sends: tracks.map((t) => t.send), wants: tracks.map((t) => t.want) }
}

const labelsOf = (sends: PlannedListen['sends']) => [
  ...new Set(
    sends.map(({ want }) =>
      want.goesTo ? `${want.goesTo}: ${want.label}` : want.label,
    ),
  ),
]

const nothing = (missing: string[]) =>
  new MixingConflictError(`Nothing to listen to. ${missing.join(' ')}`)

function refuseNothing(plan: PlannedListen): void {
  if (plan.sends.length === 0) throw nothing(plan.missing)
}
