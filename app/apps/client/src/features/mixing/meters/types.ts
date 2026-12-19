/** A meter set a page watches: the strips' levels and gain reduction, the analyser, or Host FX's slots (`hostfx:<slot>:in`, `:out`, gain reduction by `hostfx:<slot>:<effect>`). */
export type MeterSet = 'levels' | 'rta' | 'hostfx' | 'broadcast'

/** A strip's level in dBFS: one number, or left and right (the main LR). */
export type StripLevel = number | [number, number]

/** How far a strip's gate and compressor turn it down now, in dB (0 or less). */
export interface GainReduction {
  gate?: number
  comp?: number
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
