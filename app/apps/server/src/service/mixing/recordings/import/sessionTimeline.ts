import type { ParsedSession } from './types'

/** Where the audio of these tracks starts and ends, seconds: the silence before it is left out. */
export function sessionTimeline(
  session: ParsedSession,
  tracks: number[],
): { startAt: number; end: number } {
  const playable = tracks.flatMap(
    (i) => session.tracks[i]?.clips.filter((c) => c.file && !c.muted) ?? [],
  )
  if (playable.length === 0) return { startAt: 0, end: 0 }
  return {
    startAt: Math.max(0, Math.min(...playable.map((c) => c.start))),
    end: Math.max(...playable.map((c) => c.start + c.length)),
  }
}
