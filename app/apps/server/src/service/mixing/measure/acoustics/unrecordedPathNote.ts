import type { CaptureRecord } from '../store/types'

/**
 * A note when real captures don't say what processing was in their path
 * (made before it was recorded, or played by an audio interface): a
 * compressor, limiter, automix or bus EQ left on then is in their curves.
 * A capture routed by measure_speakers had its mix's processing taken out.
 * Undefined when every capture says.
 */
export function unrecordedPathNote(
  captures: CaptureRecord[],
): string | undefined {
  const speakers = new Set(
    captures
      .filter((c) => !c.simulated && !c.chain?.neutralised && !c.routing)
      .map((c) => c.speakerId),
  )
  if (speakers.size === 0) return undefined
  return `Processing in the path was not recorded for ${[...speakers].join(', ')}: a compressor, limiter, automix or bus EQ left on then is in these curves. Re-measure them to be sure.`
}
