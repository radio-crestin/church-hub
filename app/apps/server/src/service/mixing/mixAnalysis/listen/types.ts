import type { PlanText } from '../../planText/planText'
import type { TapPoint, UsbSend } from '../types'

/** What an agent asks to listen to: one of these. */
export interface ListenSource {
  /** A channel on its own, at `point` (its processing done, before the fader, when left out). */
  channel?: number
  point?: ListenPoint
  /** Main L and R. */
  main?: boolean
  bus?: number
  matrix?: number
  /** A socket on the console, as its routing feeds it. */
  output?: { port: 'local' | 'aux' | 'p16' | 'main'; number: number }
  /** A speaker of the room, by name or id: what its output sends it. */
  speaker?: string
  /** The virtual mixer's channel, group, effects bus or "Master". */
  virtual?: string
  /** A strip through the console's solo bus, as its headphones play it: "ch/05", "dca/2". */
  solo?: string
}

export type ListenPoint = Exclude<TapPoint, 'mix' | 'unknown'>

/** One sound to bring to the computer, as each console family names it. */
export interface ListenWant {
  /** "Ch 5 "Bass"", "Bus 3 'Monitor L'", "Main L". */
  label: string
  /** The speaker or socket it goes to, when it was asked for by one: "Monitor 1 (Out 3)". */
  goesTo?: string
  channel?: number
  /** X32: the output source (4-19 Bus 1-16, 26-57 direct outs); X Air: the send source (26-31 Bus 1-6); WING: the number in `group`. */
  source: number
  /** WING: a mix's group of sources (MAIN, BUS, MTX). */
  group?: string
  /** The taps it may be taken at, best first; the first is what it is set to when a send has to be set. */
  taps: string[]
  /** X32, WING: only this output's own feed (`/outputs/main/09`, `/routing/local/03`), its tap included. */
  output?: string
  /** It comes through the solo bus: soloed before (PFL) or after (AFL) its fader, or as the console is set to. */
  solo?: 'pfl' | 'afl' | 'as-set'
  /** A channel may come as its socket, before any processing, when nothing better is there. */
  orSocket?: boolean
}

/** What a USB send carries for a want, and the routing it takes. */
export interface PlannedListen {
  sends: (UsbSend & { want: ListenWant })[]
  /** Every change is to what the computer gets: a card block (X32), a USB send (X Air). */
  changes: {
    address: string
    value: string | number
    from: string | number
    purpose: PlanText
  }[]
  /** What the console can't give now, and why. */
  missing: string[]
}
