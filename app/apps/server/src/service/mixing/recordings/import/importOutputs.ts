import type { AudioInfo, ImportOutput, ParsedSession } from './types'

/** The tracks an import writes: one per mono track, the two sides of a stereo one. */
export function importOutputs(
  session: ParsedSession,
  infos: Map<string, AudioInfo>,
): ImportOutput[] {
  return session.tracks.flatMap((track, i): ImportOutput[] => {
    const key = String(i + 1)
    if (track.sourceChannel !== undefined)
      return [{ key, name: track.name, track: i }]
    const width = Math.max(
      1,
      ...track.clips.map(
        (c) =>
          c.channels?.length ??
          (c.file ? (infos.get(c.file)?.channels ?? 1) : 1),
      ),
    )
    if (width < 2) return [{ key, name: track.name, track: i }]
    return [
      { key: `${key}L`, name: `${track.name} L`, track: i, side: 0 },
      { key: `${key}R`, name: `${track.name} R`, track: i, side: 1 },
    ]
  })
}
