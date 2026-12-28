import type { CaptureProblem, StreamEngineStatus } from '../types'

/** What the engine runs: one relay or camera stream. */
export interface EngineJob {
  source: 'obs-relay' | 'camera'
  hlsDir: string
  youtubeUrl: string | null
  encoder: NonNullable<StreamEngineStatus['encoder']>
  /** Masked out of FFmpeg's logs (the stream keys). */
  secrets: string[]
  /** FFmpeg's args for a start; `append` when the stream's HLS goes on. */
  args: (append: boolean) => string[]
  /** Looks for why the stream ended by itself, for the pages; null: not known. */
  findProblem?: (signal: AbortSignal) => Promise<CaptureProblem | null>
}
