import {
  type LibraryManifest,
  type LibraryShardSong,
  type ParsedOpenSongVerse,
  parseOpenSongXml,
  readLibraryShard,
} from '@church-hub/song-formats'

/** A shared library's list of songs (its manifest), or null when gone. */
export async function fetchManifest(
  manifestUrl: string,
): Promise<LibraryManifest | null> {
  const response = await fetch(manifestUrl, { cache: 'no-cache' })
  if (response.status === 404 || response.status === 403) return null
  if (!response.ok) throw new Error(`Manifest: ${response.status}`)
  return (await response.json()) as LibraryManifest
}

/** The songs with these ids, each shard the manifest names for them read once. */
export async function fetchLibrarySongs(
  manifestUrl: string,
  manifest: LibraryManifest,
  songIds: string[],
): Promise<LibraryShardSong[]> {
  const wanted = new Set(songIds)
  const paths = new Set(
    manifest.songs.filter((song) => wanted.has(song.id)).map((s) => s.path),
  )
  const shards = manifest.shards.filter((shard) => paths.has(shard.path))
  const read = await Promise.all(
    shards.map(async (shard) => {
      const response = await fetch(new URL(shard.path, manifestUrl))
      if (!response.ok) throw new Error(`Shard: ${response.status}`)
      const { songs } = await readLibraryShard(
        new Uint8Array(await response.arrayBuffer()),
        shard,
      )
      return songs.filter((song) => wanted.has(song.id))
    }),
  )
  return read.flat()
}

/** A song's verses, from the shard the manifest names for it. */
export async function fetchSongVerses(
  manifestUrl: string,
  manifest: LibraryManifest,
  songId: string,
): Promise<{ title: string; verses: ParsedOpenSongVerse[] } | null> {
  const [song] = await fetchLibrarySongs(manifestUrl, manifest, [songId])
  if (!song) return null
  return { title: song.title, verses: parseOpenSongXml(song.xml).verses }
}
