/** A console channel as the console has it now: its name, what it takes its signal from and its preamp. */
export interface LiveInput {
  channel: number
  /** "Ch 3 'Gtr' ← In 3" */
  label: string
  name?: string
  /** What it takes its signal from: "In 3", "Aux 2", "USB 3", "off". */
  source?: string
  /** The analog socket it takes, when it takes one. */
  input?: number
  /** Other channels on the same socket: they share one preamp (gain and phantom). */
  sharesInputWith?: number[]
  gainDb?: number
  phantom?: boolean
  /** Something the console didn't say, so nothing was guessed. */
  note?: string
}
