import type { WavInfo } from './types'

/** The frames from `fromMs` to `toMs` (or the end): the first and how many. */
export function frameRange(
  info: WavInfo,
  fromMs: number,
  toMs?: number,
): { first: number; count: number } {
  const frame = (info.bitDepth / 8) * info.channels
  const total = Math.floor(info.dataBytes / frame)
  const first = Math.min(
    total,
    Math.max(0, Math.floor((fromMs / 1000) * info.sampleRate)),
  )
  const last =
    toMs === undefined
      ? total
      : Math.min(
          total,
          Math.max(first, Math.floor((toMs / 1000) * info.sampleRate)),
        )
  return { first, count: last - first }
}
