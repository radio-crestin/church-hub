import {
  type LibraryManifest,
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

/** A song's verses, from the shard the manifest names for it. */
export async function fetchSongVerses(
  manifestUrl: string,
  manifest: LibraryManifest,
  songId: string,
): Promise<{ title: string; verses: ParsedOpenSongVerse[] } | null> {
  const entry = manifest.songs.find((song) => song.id === songId)
  const shard = entry && manifest.shards.find((s) => s.path === entry.path)
  if (!entry || !shard) return null
  const response = await fetch(new URL(shard.path, manifestUrl))
  if (!response.ok) throw new Error(`Shard: ${response.status}`)
  const { songs } = await readLibraryShard(
    new Uint8Array(await response.arrayBuffer()),
    shard,
  )
  const song = songs.find((candidate) => candidate.id === songId)
  if (!song) return null
  return { title: song.title, verses: parseOpenSongXml(song.xml).verses }
}
