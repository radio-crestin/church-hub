import { setTimeout as sleep } from 'node:timers/promises'

import { endableListen } from './endListening'
import { nothingToListenTo } from './nothingToListenTo'
import type { ListenWant, PlannedListen } from './types'
import type { PickedAudioDevice } from '../../recordings/recorder/pickAudioDevice'
import type { RoutingSnapshot } from '../../routing/types'
import type { MixWriter } from '../../tools/types'
import { captureFromUsb } from '../captureFromUsb'
import { restoreTaps } from '../taps/restoreTaps'
import { setListeningRouting } from '../taps/setListeningRouting'
import type { Capture, UsbSend } from '../types'

/** After a send is set, the sound still on its way through the USB is the old one. */
const SETTLE_MS = 150

export type Listened = Omit<Capture, 'id' | 'consoleKey' | 'createdAt'> & {
  /** What each track is, in the order of the tracks. */
  wants: ListenWant[]
  /** A USB send or card block was set for the listen, and put back. */
  routed: boolean
}

export interface TakeListen {
  consoleId: string
  card: PickedAudioDevice
  seconds: number
  /** What the plan reads besides the routing. */
  extra: string[]
  /** The plan on the routing as it was read; planned again in the console's turn when it changes something. */
  first: PlannedListen
  planOn: (snapshot: RoutingSnapshot) => PlannedListen
  writer: MixWriter
  signal?: AbortSignal
  starting: (labels: string[]) => void
  /** What the console does only while the sound is taken (a solo), undone before the USB goes back. */
  during?: <T>(run: () => Promise<T>, warnings: string[]) => Promise<T>
}

/**
 * Records a planned listen from the console's USB, one track per send. What the computer gets is set for its seconds
 * when the plan asks, and put back also when it is stopped or fails; a recording or playback that starts ends it.
 */
export async function takeListen(
  id: string,
  listen: TakeListen,
): Promise<Listened> {
  const { card, first, seconds, signal, starting } = listen
  if (first.sends.length === 0) throw nothingToListenTo(first.missing)
  const warnings: string[] = []
  const during = listen.during ?? ((run) => run())
  if (first.changes.length === 0) {
    const { sends, wants } = tracksOf(first)
    const take = (stop?: AbortSignal) =>
      during(() => {
        starting(labelsOf(first.sends))
        return captureFromUsb(id, card, sends, seconds, stop)
      }, warnings)
    // Only what the console was changed for has to give way to a recording.
    const taken = listen.during
      ? await endableListen(signal, take)
      : await take(signal)
    return { ...taken, wants, missing: first.missing, warnings, routed: false }
  }
  return endableListen(signal, async (stop) => {
    const plan = await setListeningRouting({
      consoleId: listen.consoleId,
      label: `Listening to ${labelsOf(first.sends).join(', ')}`,
      extra: listen.extra,
      plan: listen.planOn,
      writer: listen.writer,
      unpaced: true,
    })
    const { sends, wants } = tracksOf(plan)
    let taken: Awaited<ReturnType<typeof captureFromUsb>>
    try {
      if (plan.sends.length === 0) throw nothingToListenTo(plan.missing)
      taken = await during(async () => {
        starting(labelsOf(plan.sends))
        await sleep(SETTLE_MS)
        return captureFromUsb(id, card, sends, seconds, stop)
      }, warnings)
    } finally {
      const { restored } = await restoreTaps(listen.consoleId, listen.writer)
      const left = restored.filter((r) => !r.verified)
      if (left.length) {
        warnings.push(
          `What the computer gets didn't all go back: ${left.map((r) => `${r.address} (${r.error})`).join(', ')}. usb_routing_restore puts it back.`,
        )
      }
    }
    if (stop.aborted) warnings.push('It was stopped early.')
    return { ...taken, wants, missing: plan.missing, warnings, routed: true }
  })
}

/** One track per USB send: two things asked for that are the same sound (a bus, and the speaker on it) share it. */
export function tracksOf(plan: PlannedListen): {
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

export const labelsOf = (sends: PlannedListen['sends']) => [
  ...new Set(
    sends.map(({ want }) =>
      want.goesTo ? `${want.goesTo}: ${want.label}` : want.label,
    ),
  ),
]
