import {
  SONG_SHARDS_FORMAT,
  SONG_SHARDS_VERSION,
  type SongShardsIndex,
} from '@church-hub/song-formats'

import { fetchLink } from '../links/fetchLink'

/** Downloads a sharded source's index (a few KB). */
export async function readShardsIndex(url: string): Promise<SongShardsIndex> {
  const text = new TextDecoder().decode(await fetchLink(url))
  let index: SongShardsIndex | null = null
  try {
    index = JSON.parse(text)
  } catch {
    // Not JSON (a page saying the file is gone, say): refused below.
  }
  if (index?.format !== SONG_SHARDS_FORMAT || !Array.isArray(index.shards)) {
    throw new Error('The link is not a Church Hub song source')
  }
  if (index.version > SONG_SHARDS_VERSION) {
    throw new Error('This song source needs a newer Church Hub')
  }
  return index
}
