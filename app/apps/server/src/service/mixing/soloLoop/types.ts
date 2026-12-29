import type { PlanText } from '../planText/planText'

/**
 * The solo loop: the console's Phones output cabled back into one or two of its own inputs. Whatever is soloed reaches
 * the computer on those channels' USB sends, so Listen hears what the solo bus hears. It only holds while the loop
 * channels stay muted and in no mix: a loop channel on the main, or sending to any bus, feeds the phones back round.
 */
export interface SoloLoop {
  /** The channels the phones come back on, 1 or 2. */
  channels: number[]
  /** What the loop reads against the console's own meter, once calibrated (dB). */
  offsetDb?: number
  /** The person's own words about it ("Phones → In 15-16 with a short TRS cable"). */
  note?: string
}

/** danger: it feeds the phones back into themselves, or the loop stops hearing the solo bus. */
export type SoloLoopSeverity = 'danger' | 'warning'

/** What is wrong, for the app to say in its own words: unmuted, on the main, sending, playing USB, in a DCA. */
export type SoloLoopProblemKind =
  | 'unmuted'
  | 'main'
  | 'send'
  | 'usbReturn'
  | 'dca'

export interface SoloLoopProblem {
  channel: number
  kind: SoloLoopProblemKind
  /** `send`: where it sends ("bus 5", "FX send 2") and how much (dB). */
  send?: {
    what: string
    to: { kind: 'bus' | 'fxsend' | 'matrix' | 'extramain'; number: number }
    db: number
  }
  /** `dca`: the DCAs it is in. */
  dcas?: number[]
  /** In words: "Ch 13 is assigned to the main: that feeds the phones back into themselves." */
  what: string
  severity: SoloLoopSeverity
  /** The write that puts it right, to offer the person (never written without them). */
  fix?: { address: string; value: string | number }
}

export interface SoloLoopStatus {
  channels: number[]
  problems: SoloLoopProblem[]
  /** No danger: nothing feeds back, and the loop hears the phones. */
  safe: boolean
}

/** One write by its OSC address, with its value as the console or a person gives it (ON, true, 1, -90). */
export interface AddressWrite {
  address: string
  value: string | number | boolean | number[]
}

/** What one write would do to the loop: refused unless confirmed (it feeds back or deafens the loop), or worth saying. */
export interface SoloLoopVerdict {
  refusal: string | null
  /** The refusal as a routing plan's conflict, said by the app in the person's language. */
  conflict: PlanText | null
  warning: string | null
}

/** Read console values by OSC address, as readConsoleValues returns them. */
export type ConsoleRead = (address: string) => string | number | undefined
