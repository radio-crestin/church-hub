import type { MixParamValue } from '../../types'

/** One step of the audio process's `acoustics.render`, in the order given. */
export type RenderOp =
  | { kind: 'gain'; db: number }
  | { kind: 'highpass' | 'lowpass'; hz: number; q?: number }
  | {
      kind: 'bell' | 'lowshelf' | 'highshelf'
      hz: number
      db: number
      q: number
    }
  | {
      kind: 'compressor'
      thresholdDb: number
      ratio: number
      attackMs: number
      releaseMs: number
      kneeDb?: number
      makeupDb?: number
    }
  | {
      kind: 'gate'
      thresholdDb: number
      rangeDb: number
      attackMs: number
      holdMs: number
      releaseMs: number
    }

/** A channel's parameters by their path under it (`eq/2/g`, `mix/fader`), its preamp's gain as `headamp/gain`. */
export type ChannelRead = (path: string) => MixParamValue | undefined

/** A stage's audio: the ops that render it, and what of it can't be rendered, each with why. */
export interface Rendered {
  ops: RenderOp[]
  notSimulated: string[]
}

/** One stage of a channel's processing, in signal order. */
export interface ChainStage {
  name: string
  /** Whether a parameter (its path under the channel) belongs to it. */
  owns: (path: string) => boolean
  /**
   * `ahead`: the captured signal hasn't been through it, so its sound as `after` sets it; otherwise the signal
   * already went through it as `before`, so what turns that into `after` (called only when one of its values changes).
   */
  render: (before: ChannelRead, after: ChannelRead, ahead: boolean) => Rendered
}
