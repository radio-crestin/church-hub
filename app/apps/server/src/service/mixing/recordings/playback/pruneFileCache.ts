import { readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { getPlayback } from './currentPlayback'
import { mixingLogger } from '../../logger'

/** How many converted files `.files` keeps: the ones used last. */
const KEEP = 10

/** Removes all but the newest converted files from `dir`, never the one `keep` nor a file the playback is playing. */
export function pruneFileCache(dir: string, keep: string): void {
  const playing = new Set(getPlayback()?.tracks.map((t) => t.file) ?? [])
  const files = readdirSync(dir)
    .map((name) => join(dir, name))
    .filter((file) => file !== keep && !playing.has(file))
    .map((file) => ({ file, at: statSync(file).mtimeMs }))
    .sort((a, b) => b.at - a.at)
  for (const { file } of files.slice(KEEP - 1)) {
    rmSync(file, { force: true })
    mixingLogger.debug(`Removed the converted file ${file}`)
  }
}
