import type { CaptureProblem } from '../types'

/**
 * The stream's FFmpeg didn't start. The pages get the problem found, or this
 * general message; FFmpeg's own words (`cause`) are for the log.
 */
export class StreamStartError extends Error {
  constructor(
    cause: unknown,
    readonly problem: CaptureProblem | null,
  ) {
    super('Failed to start stream', { cause })
  }
}
