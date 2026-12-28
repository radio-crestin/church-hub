/**
 * A meter set a page watches: the strips' levels and gain reduction, the
 * analyser, Host FX's slots (`hostfx:<slot>:in`, `:out`, gain reduction by
 * `hostfx:<slot>:<effect>`), the broadcast mix's, this computer's sound inputs'
 * (`input:<device>`, `input:<device>:<n>`), or the console's other
 * meters (X Air: its sockets, USB, effects, outputs, automix and DCAs), which
 * arrive as levels of their own labels (`in/01`, `out/aux/1`, `dca/1`) and
 * are read like a strip's.
 */
export type MeterSet =
  | 'levels'
  | 'rta'
  | 'hostfx'
  | 'broadcast'
  | 'inputs'
  | 'console'

/** A strip's level in dBFS: one number, or left and right (the main LR). */
export type StripLevel = number | [number, number]

/** How far a strip's gate and compressor turn it down now, in dB (0 or less). */
export interface GainReduction {
  gate?: number
  comp?: number
  /** The automixer's gain on a channel (X Air, Routing & FX › Meters). */
  automix?: number
}

/** The levels frame /ws pushes (`mixing_meters`), by strip path. */
export interface LevelsFrame {
  levels: Record<string, StripLevel>
  gr: Record<string, GainReduction>
}

/** The analyser frame /ws pushes (`mixing_rta`): dB per band, 20 Hz to 18.7 kHz on a log scale. */
export interface RtaFrame {
  bins: number[]
  source: string | null
}
