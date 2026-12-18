import type { PlanText } from '../../planText/planText'
import type { RecordSource, RoutingChange } from '../types'

/** A suggestion the user approved, with what it changes: what the send carried before and after, on input patch `patchHash`. */
export interface RoutingApproval {
  /** The suggestion's id: "tap:3", "add:11@18". */
  id: string
  /** What the send carried when it was approved, without channel names ("Ch 1 (In 9), input"). */
  before: string
  /** What it carries once made ("In 9 → Ch 1"). */
  after: string
  /** The input patch it was approved on (patchHash). */
  patchHash: string
  approvedAt: string
}

/** The choice remembered for a console's USB sends (X Air), so the next recording doesn't ask again. */
export interface RecordingPrefs {
  /** Changes to make each time they are needed, while the patch and the send are as when approved. */
  approved: RoutingApproval[]
  /** Suggestion ids not to make, and not to ask about again. */
  declined: string[]
  decidedAt: string
}

/** Inputs a recording leaves out ("Ch 17-18"), and why, in the person's language. */
export interface MissingInputs {
  inputs: number[]
  labels: PlanText
  why: PlanText
}

export interface PlannedTrack {
  usb: number
  /** What it records, short: "In 14" (a socket, or the socket of the channel it taps), "Ch 6", "Aux in L". */
  input: string
  /** The channels whose signal it is: those that take its socket, or the channel it taps (17-18: the aux return). */
  channels: number[]
  /** What the send carries in words: "In 14 → Ch 11 'Pastor'", "Ch 1 'Pastor' (In 9), input". */
  label: string
  /** The track's name: its channels' names, else the channels ("Ch 11"), else the socket ("In 11"). */
  name: string
  /** What it counts as recorded, for what is left out: channels, or sockets when recording sockets. */
  covers: number[]
}

/** One USB channel the computer records, as it is now. */
export interface PlanSend {
  usb: number
  /** What it carries now, in words. */
  now: string
  tap?: string
  /** The name of the track it gives as it is; absent when it isn't recorded (kept, a duplicate). */
  track?: string
  /** Why it isn't recorded as it is. */
  kept?: PlanText
}

export interface RecordingProposal {
  /** Stable for the remembered choice: "tap:3" (USB 3 to the socket, AIN), "add:11@18" (Ch 11 onto USB 18). */
  id: string
  kind: 'tap' | 'add'
  usb: number
  changes: RoutingChange[]
  /** "USB 3: Ch 1 'Pastor' (In 9), input ⇒ In 9 → Ch 1 'Pastor' (tap IN → AIN, src 0 → 8)": now ⇒ after. */
  title: string
  why: PlanText
  /** What the send carries now, and once made, in words. */
  before: string
  after: string
  /** It changes what the send carries (another source, not just another tap of it): shown first, flagged. */
  changesContent: boolean
  /** The track the send gives once made. */
  track: PlannedTrack
  /** Pre-selected: what Church Hub suggests. */
  recommended: boolean
  /** What the user chose before for this console, when it still applies. */
  decided?: 'approved' | 'declined'
  /** Approved before but asked again, and why ("the input patch changed since you approved this"). */
  askAgain?: PlanText
  /** What an approval saves: before and after without channel names, and the patch. */
  approval: Omit<RoutingApproval, 'approvedAt'>
}

export interface RecordingPlan {
  source: RecordSource
  /** What will be recorded as the sends are now, in USB order. */
  tracks: PlannedTrack[]
  /** Each USB channel the computer records, as it is now. */
  sends: PlanSend[]
  /** Sends left as they are and not recorded: the mixes, unknown sources. */
  kept: Array<{ usb: number; label: string; why: PlanText }>
  proposals: RecordingProposal[]
  /** Inputs (channels, or sockets) that won't be recorded, with why. */
  missing?: MissingInputs
  /** What to know once: the IN tap follows a channel's USB return. */
  notes: PlanText[]
  /** The input patch the plan was made on (patchHash). */
  patchHash: string
  /** The channels (or sockets) to record. */
  wanted: number[]
}

export interface PlanOptions {
  /** USB channels the computer's sound card records (18 with ASIO, 8 on Windows WASAPI). */
  carried: number
  /** Why fewer than all of them are carried, when they are. */
  carriedWhy?: PlanText
  prefs?: RecordingPrefs | null
  /** Only these channels (1-18; 17-18 the aux return), or sockets (In 1-16, 17-18 Aux in L/R) when recording sockets. */
  chosen?: number[]
  /** Addresses not to touch (RESERVED_ADDRESSES). */
  reserved?: ReadonlySet<string>
  /** Channel names by channel number ("17" the aux return), for titles and track names. */
  names?: Record<string, string>
  /** "channels" (default): one track per channel, tap IN; "sockets": the input sockets, tap AIN (only when asked). */
  source?: RecordSource
}

export interface BeforeAfterRow {
  usb: number
  /** What it carries now, and once the approved changes are made. */
  now: string
  after: string
  /** The track it gives once made (null: not recorded). */
  track: string | null
  /** The suggestions that change it. */
  changes: string[]
  /** It will carry another source, not the same one at another tap. */
  changesContent: boolean
}
