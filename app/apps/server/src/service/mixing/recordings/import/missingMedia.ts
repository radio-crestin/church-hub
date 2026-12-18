import type { ParsedSession } from './types'

/** The files nobody found, with the tracks that use them. */
export function missingMedia(
  session: ParsedSession,
): Array<{ ref: string; tracks: string[] }> {
  const missing = new Map<string, Set<string>>()
  for (const track of session.tracks) {
    for (const clip of track.clips) {
      if (clip.file || clip.muted) continue
      const tracks = missing.get(clip.ref) ?? new Set<string>()
      tracks.add(track.name)
      missing.set(clip.ref, tracks)
    }
  }
  return [...missing].map(([ref, tracks]) => ({ ref, tracks: [...tracks] }))
}
