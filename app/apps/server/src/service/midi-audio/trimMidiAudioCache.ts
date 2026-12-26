import { readdir, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'

import { midiDir } from './midiStore'

/** About an hour and a half of music: a minute is 10 MB. */
const MAX_CACHE_BYTES = 1024 ** 3

/**
 * Deletes the audio rendered longest ago or least lately played, past the
 * cache's size; it is rendered again when it's next played.
 */
export async function trimMidiAudioCache(keepPath: string): Promise<void> {
  const dir = midiDir()
  const names = (await readdir(dir)).filter((name) => name.endsWith('.wav'))
  const files = await Promise.all(
    names.map(async (name) => {
      const path = join(dir, name)
      const { size, mtimeMs } = await stat(path)
      return { path, size, usedAt: mtimeMs }
    }),
  )
  files.sort((a, b) => b.usedAt - a.usedAt)
  let total = 0
  for (const file of files) {
    total += file.size
    if (total > MAX_CACHE_BYTES && file.path !== keepPath) await rm(file.path)
  }
}
