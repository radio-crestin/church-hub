import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { normalizePath } from 'vite'

import {
  FIRST_SONGS,
  LATER_SONGS,
} from './src/features/browser-server/worker/songLibraryParts'
import { DEMO_SONGS } from './src/features/demo/demoSongs'
import { SONGS_PAGE_SIZE } from './src/features/songs/constants/songsPageSize'

interface Song {
  title: string
}

/** A part of the library: its fixture name and its text. */
export interface SongLibraryPart {
  name: string
  text: string
}

/** By title as SQLite orders them (BINARY: by UTF-8 bytes), ties as they were. */
function byTitle(songs: Song[]): Song[] {
  return songs
    .map((song, index) => ({ song, index, key: Buffer.from(song.title) }))
    .sort((a, b) => Buffer.compare(a.key, b.key) || a.index - b.index)
    .map(({ song }) => song)
}

/** A guest's songs list opens on its first page by title (none presented yet). */
function isFirst(songs: Song[]): (song: Song) => boolean {
  const firstPage = new Set(songs.slice(0, SONGS_PAGE_SIZE))
  return (song) => firstPage.has(song) || DEMO_SONGS.includes(song.title)
}

/**
 * The song library's two parts (songLibraryParts.ts): the songs a guest's or
 * the demo's first screens show (a songs list's first page, the demo's
 * songs), and every other song, one per line by title, so a songs list
 * fills in from its top.
 */
export function splitSongLibrary(fixturePath: string): SongLibraryPart[] {
  const songs = byTitle(JSON.parse(readFileSync(fixturePath, 'utf8')))
  const first = isFirst(songs)
  const later = songs.filter((song) => !first(song))
  return [
    { name: FIRST_SONGS, text: JSON.stringify(songs.filter(first)) },
    { name: LATER_SONGS, text: later.map((s) => JSON.stringify(s)).join('\n') },
  ]
}

/** Where the dev server serves the parts from (its own build never writes them). */
const SERVED_DIR = normalizePath(
  fileURLToPath(
    new URL('./node_modules/.cache/browser-server-fixtures/', import.meta.url),
  ),
)

/** Writes a part for the dev server; its path. */
export function servedPart(part: SongLibraryPart): string {
  mkdirSync(SERVED_DIR, { recursive: true })
  const path = `${SERVED_DIR}${part.name}`
  writeFileSync(path, part.text)
  return path
}
