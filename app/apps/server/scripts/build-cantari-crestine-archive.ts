#!/usr/bin/env bun
/**
 * Builds Church Hub's Cântări Creștine song source: every song on
 * cantaricrestine.ro, in one song bundle (docs/managed-song-sources.md).
 *
 *   bun scripts/build-cantari-crestine-archive.ts <out-dir>
 *
 * Writes <id>.chsongs, <id>-opensong.zip and <id>.chsongs.sha256, and nothing
 * at all when the site's answer is not whole (a page fails or is missing, or
 * far fewer songs than it has): what is published stays as it is.
 * CANTARI_CRESTINE_API_URL reads another address (the e2e suite's stand-in),
 * CANTARI_CRESTINE_MIN_SONGS lowers the least a whole site has.
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { compareSiteSongs } from './cantari-crestine/compareSiteSongs'
import { readSiteSongs } from './cantari-crestine/readSiteSongs'
import { siteSongToBundleSong } from './cantari-crestine/siteSongToBundleSong'
import source from '../src/service/song-sources/built-in/cantari-crestine.json'
import { assembleBundle } from '../src/service/song-sources/bundle/assembleBundle'
import { zipBundleFiles } from '../src/service/song-sources/bundle/zipBundleFiles'

const API_URL =
  process.env.CANTARI_CRESTINE_API_URL ??
  'https://www.cantaricrestine.ro/api.php'
/** The site had 31,410 songs in December 2026; it may drop some, not this many. */
const MIN_SONGS = Number(process.env.CANTARI_CRESTINE_MIN_SONGS ?? 28_000)

async function main() {
  const [outDir] = process.argv.slice(2)
  if (!outDir) throw new Error('usage: <out-dir>')

  const siteSongs = await readSiteSongs(API_URL)
  if (siteSongs.length < MIN_SONGS) {
    throw new Error(
      `The site gave ${siteSongs.length} songs, fewer than ${MIN_SONGS}: nothing written`,
    )
  }
  const songs = siteSongs
    .sort(compareSiteSongs)
    .flatMap((song) => siteSongToBundleSong(song) ?? [])

  const bundle = assembleBundle(
    { name: source.name, categoryName: source.categoryName },
    songs,
  )
  const { checksum } = bundle.manifest
  // biome-ignore lint/suspicious/noConsole: CI log of what was built
  console.log(
    `${songs.length} songs of the site's ${siteSongs.length}, checksum ${checksum}`,
  )
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `checksum=${checksum}\n`)
  }

  const archive = await zipBundleFiles(bundle)
  mkdirSync(outDir, { recursive: true })
  writeFileSync(join(outDir, `${source.id}.chsongs`), archive)
  writeFileSync(join(outDir, `${source.id}-opensong.zip`), archive)
  writeFileSync(join(outDir, `${source.id}.chsongs.sha256`), `${checksum}\n`)
}

await main()
