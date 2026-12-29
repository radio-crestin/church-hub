/**
 * What a meter watcher asks for: the strips' levels and gain reduction, the
 * analyser, the Host FX slots' (levels `hostfx:<slot>:in` and `:out`, gain
 * reduction `hostfx:<slot>:<effect>`), the broadcast mix's (`broadcast:…`),
 * this computer's sound inputs' (`input:…`, where a virtual mixer's are
 * chosen), or the console's other meters (its sockets, USB, effects, outputs,
 * automix and DCAs; X Air only), which come as a levels frame of their own
 * labels (`in/01`, `out/aux/1`, `dca/1`).
 */
export type MeterSet =
  | 'levels'
  | 'rta'
  | 'hostfx'
  | 'broadcast'
  | 'inputs'
  | 'console'

/** A strip's level in dBFS: one number, or left and right for a stereo strip (the main LR). */
export type StripLevel = number | [number, number]

/** How far a strip's gate and compressor turn it down now, in dB (0 or less). */
export interface GainReduction {
  gate?: number
  comp?: number
  /** The automixer's gain on a channel (X Air, Mixer › More › All meters). */
  automix?: number
}

/**
 * The meters since the last frame, by strip path (`ch/01`, `bus/1`, `lr`):
 * the loudest level in that time (so a short peak is never lost between
 * frames) and the deepest gain reduction.
 */
export interface LevelsFrame {
  levels: Record<string, StripLevel>
  gr: Record<string, GainReduction>
}

/** The analyser now: dB per band, 20 Hz to 18.7 kHz on a log scale; `source` is the strip it measures, null for the console's own choice. */
export interface RtaFrame {
  bins: number[]
  source: string | null
}
