#!/usr/bin/env bun
/**
 * Builds Church Hub's Cântări Creștine song source: every song on
 * cantaricrestine.ro, in files of about 500 songs and an index of them
 * (docs/managed-song-sources.md).
 *
 *   bun scripts/build-cantari-crestine-archive.ts <out-dir> [published-index]
 *
 * Writes <id>.json (the index) and the <id>-NN.json.gz files that are not
 * already as `published-index` (the index published now) has them: a day's
 * few changed songs are a few files to upload. Writes nothing when the songs
 * are the published ones, or when the site's answer is not whole (a page
 * fails or is missing, or far fewer songs than it has): what is published
 * stays as it is. CANTARI_CRESTINE_API_URL reads another address (the e2e
 * suite's stand-in), CANTARI_CRESTINE_MIN_SONGS lowers the least a whole
 * site has.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { readSiteSongs } from './cantari-crestine/readSiteSongs'
import { siteSongToLibrarySong } from './cantari-crestine/siteSongToLibrarySong'
import source from '../src/service/song-sources/built-in/cantari-crestine.json'
import { buildSongShards } from '../src/service/song-sources/shards/buildSongShards'
import type { SongShardsIndex } from '../src/service/song-sources/shards/types'

const API_URL =
  process.env.CANTARI_CRESTINE_API_URL ??
  'https://www.cantaricrestine.ro/api.php'
/** The site had 31,410 songs in December 2026; it may drop some, not this many. */
const MIN_SONGS = Number(process.env.CANTARI_CRESTINE_MIN_SONGS ?? 28_000)

/** The published index; none yet the first time. */
function readPublished(file: string | undefined): SongShardsIndex | null {
  if (!file || !existsSync(file)) return null
  return JSON.parse(readFileSync(file, 'utf8')) as SongShardsIndex
}

async function main() {
  const [outDir, publishedFile] = process.argv.slice(2)
  if (!outDir) throw new Error('usage: <out-dir> [published-index]')
  const published = readPublished(publishedFile)

  const siteSongs = await readSiteSongs(API_URL)
  if (siteSongs.length < MIN_SONGS) {
    throw new Error(
      `The site gave ${siteSongs.length} songs, fewer than ${MIN_SONGS}: nothing written`,
    )
  }
  const songs = siteSongs.flatMap((song) => siteSongToLibrarySong(song) ?? [])
  const { index, files } = await buildSongShards(source, songs)

  const publishedHashes = new Map(
    published?.shards.map((shard) => [shard.path, shard.hash]),
  )
  const changed = index.shards.filter(
    (shard) => publishedHashes.get(shard.path) !== shard.hash,
  )
  // biome-ignore lint/suspicious/noConsole: CI log of what was built
  console.log(
    `${songs.length} songs of the site's ${siteSongs.length}, ${changed.length} of ${index.shards.length} files changed, checksum ${index.checksum}`,
  )
  if (index.checksum === published?.checksum) return

  mkdirSync(outDir, { recursive: true })
  for (const { path } of changed) {
    writeFileSync(join(outDir, path), files.get(path) as Uint8Array)
  }
  writeFileSync(join(outDir, `${source.id}.json`), JSON.stringify(index))
}

await main()
