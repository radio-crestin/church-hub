import { queryOptions, useQuery } from '@tanstack/react-query'

import { getSongChordVersions } from '../service/chordVersions'

export const chordVersionsQueryKey = (songId: number) => [
  'chord-versions',
  songId,
]

/** A song's chord versions and this user's pick, kept fresh by the socket. */
export const chordVersionsQuery = (songId: number) =>
  queryOptions({
    queryKey: chordVersionsQueryKey(songId),
    queryFn: () => getSongChordVersions(songId),
  })

export function useChordVersions(songId: number | null) {
  const query = useQuery({
    ...chordVersionsQuery(songId ?? 0),
    enabled: songId !== null && songId > 0,
  })
  const data = query.data
  const current =
    data?.versions.find((version) => version.id === data.chordVersionId) ?? null
  return {
    ...query,
    versions: data?.versions ?? [],
    current,
    /** The chords this user picked, by slide id; null until loaded. */
    pickedChords: data
      ? (current?.chordsBySlideId ?? data.defaultChordsBySlideId)
      : null,
  }
}
