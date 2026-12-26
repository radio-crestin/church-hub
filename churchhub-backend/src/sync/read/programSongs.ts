import type { ChurchState, SyncStore } from '../state/ChurchState'
import type { Segment, Snapshot } from '../types'
import { loadLibrary } from '../loadLibrary'
import type { ReadView } from './readView'

type Program = { items?: { songUuid?: string | null }[] }

/** The songs a program plays, by uuid. */
const songsOf = (program: unknown) =>
  ((program as Program).items ?? []).flatMap(({ songUuid }) => songUuid ?? [])

/**
 * Who may open programs but not the song list still reads the songs in
 * the programs, as the program's page shows them: a device without them
 * would send an edited program back with its songs gone. Returns the view
 * with those songs, and the library they were found in; null when the
 * view needs none.
 */
export async function withProgramSongs(
  store: SyncStore,
  state: ChurchState,
  view: ReadView
): Promise<{ view: ReadView; library: Snapshot } | null> {
  if (!view.parts.has('programs') || view.parts.has('songs')) return null
  const library = await loadLibrary(store.bucket, state)
  const programSongs = new Set(library.schedules.flatMap(songsOf))
  return { view: { ...view, programSongs }, library }
}

/** The segment with the songs its programs play, which were written before it. */
export function addProgramSongs(segment: Segment, library: Snapshot): Segment {
  const played = new Set(
    segment.changes.flatMap((change) =>
      change.type === 'schedule' && change.data ? songsOf(change.data) : []
    )
  )
  for (const change of segment.changes) if (change.type === 'song') played.delete(change.uuid)
  const songs = library.songs.filter((song) => played.has(String(song.uuid)))
  return {
    ...segment,
    changes: [
      ...segment.changes,
      ...songs.map((data) => ({
        type: 'song' as const,
        uuid: String(data.uuid),
        op: 'upsert' as const,
        author: null,
        version: library.versions[`song:${data.uuid}`] ?? 0,
        data,
      })),
    ],
  }
}
