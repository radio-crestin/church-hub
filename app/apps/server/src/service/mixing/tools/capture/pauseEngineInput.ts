import { z } from 'zod'

/** AI Mixing's pauseEngine: Church Hub never needs it, and says so rather than ignoring it. */
export const pauseEngineInput = z
  .boolean()
  .optional()
  .describe(
    "AI Mixing paused its audio engine to free the sound card. Church Hub's audio process shares the card's stream with Host FX, recordings and monitors, so nothing is ever paused; when passed, the result's pauseEngine says so",
  )

/** The result with a note on pauseEngine when the caller passed it. */
export function withPauseEngineNote<T extends object>(
  result: T,
  pauseEngine: boolean | undefined,
): T | (T & { pauseEngine: string }) {
  if (pauseEngine === undefined) return result
  return {
    ...result,
    pauseEngine:
      'not needed: the audio process shares the sound card with Host FX, recordings and monitors, so nothing was paused',
  }
}
