import type { CaptureTrack, TapPoint } from './types'

/** The points along a channel, in the order the signal passes them. */
const ORDER: TapPoint[] = [
  'socket',
  'input',
  'pre-eq',
  'post-eq',
  'pre-fader',
  'post-fader',
]

/**
 * For each channel sent at two points or more, its earliest against its latest (`prepost`): what the channel's
 * processing does, measured.
 */
export function prepostPairs(
  tracks: CaptureTrack[],
): { a: number; b: number; kind: 'prepost' }[] {
  const byChannel = new Map<number, CaptureTrack[]>()
  for (const track of tracks) {
    if (track.channel === undefined || !ORDER.includes(track.point)) continue
    byChannel.set(track.channel, [
      ...(byChannel.get(track.channel) ?? []),
      track,
    ])
  }
  return [...byChannel.values()].flatMap((sent) => {
    if (sent.length < 2) return []
    const sorted = [...sent].sort(
      (x, y) => ORDER.indexOf(x.point) - ORDER.indexOf(y.point),
    )
    const first = sorted[0]
    const last = sorted.at(-1)
    return first && last && first.point !== last.point
      ? [{ a: first.track, b: last.track, kind: 'prepost' as const }]
      : []
  })
}
