import { channelsOnUsb } from './channelsOnUsb'
import { describeUsbSends } from './describeUsbSends'
import { pendingRestore } from './pendingRestore'
import { planMultitrackSends } from './planMultitrackSends'
import { approvedIds } from './recording/approvedIds'
import { beforeAfter } from './recording/beforeAfter'
import { getRecordingPrefs } from './recording/getRecordingPrefs'
import { planXairRecording } from './recording/planXairRecording'
import type {
  BeforeAfterRow,
  RecordingPlan,
  RecordingPrefs,
} from './recording/types'
import { undecided } from './recording/undecided'
import { reservedAddresses } from './reservedAddresses'
import type {
  RecordSource,
  RoutingChange,
  RoutingKind,
  RoutingRestore,
  RoutingSnapshot,
  UsbSendRow,
} from './types'
import { planWingSends } from './wing/planWingSends'
import type { PlanText } from '../planText/planText'

export interface UsbRoutingReport {
  consoleId: string
  mixerType: RoutingKind
  readAt: string
  /** Channels whose input is the computer (USB or the card) now. */
  channelsOnUsb: number[]
  /** What goes to the computer on each USB channel (X32: each card block). */
  usbSends: UsbSendRow[]
  /** X32, WING: each input already on its own card channel or USB send. X Air: nothing left to decide about the suggested changes. */
  multitrackReady: boolean
  /** What recording every input would change (X Air: the suggested and approved changes). */
  multitrackChanges: RoutingChange[]
  /** Routing Church Hub changed and has yet to put back. */
  pendingRestore: RoutingRestore | null
  /** X Air: what a recording records from the sends as they are, and the changes suggested, each a choice. */
  recording?: RecordingPlan & {
    /** USB channels the computer's sound card records. */
    carried: number
    audioInterface?: string
    /** The choice remembered for this console. */
    prefs: RecordingPrefs | null
    /** Per recorded USB channel: what it carries now and once the suggested and approved changes are made. */
    table: BeforeAfterRow[]
  }
}

/**
 * The console's USB routing with what a multitrack recording would make of it. `chosen`: the inputs to record (X32 by
 * blocks of 8 on the first card channels); `plan`: the X Air plan when the caller made it already.
 */
export function usbRoutingReport(
  snapshot: RoutingSnapshot,
  consoleId: string,
  options: {
    source: RecordSource
    carried: number
    carriedWhy?: PlanText
    audioInterface?: string
    chosen?: number[]
    plan?: RecordingPlan
  },
): UsbRoutingReport {
  const base = {
    consoleId,
    mixerType: snapshot.kind,
    readAt: snapshot.readAt,
    channelsOnUsb: channelsOnUsb(snapshot),
    usbSends: describeUsbSends(snapshot),
    pendingRestore: pendingRestore(consoleId),
  }
  if (snapshot.kind !== 'xair') {
    const reserved = new Set(reservedAddresses(consoleId, snapshot).keys())
    const changes =
      snapshot.kind === 'wing'
        ? planWingSends(snapshot, reserved, options.carried, options.chosen)
            .changes
        : planMultitrackSends(snapshot, reserved, options.chosen)
    return {
      ...base,
      multitrackReady: changes.length === 0,
      multitrackChanges: changes,
    }
  }
  const plan =
    options.plan ??
    planXairRecording(snapshot, consoleId, {
      carried: options.carried,
      carriedWhy: options.carriedWhy,
      chosen: options.chosen,
      source: options.source,
    })
  const chosen = approvedIds(plan, true)
  return {
    ...base,
    multitrackReady: undecided(plan).length === 0,
    multitrackChanges: plan.proposals
      .filter((p) => chosen.has(p.id))
      .flatMap((p) => p.changes),
    recording: {
      ...plan,
      carried: options.carried,
      ...(options.audioInterface && { audioInterface: options.audioInterface }),
      prefs: getRecordingPrefs(consoleId),
      table: beforeAfter(plan, chosen),
    },
  }
}
