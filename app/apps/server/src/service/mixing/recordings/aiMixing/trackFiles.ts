import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** The WAVs in a recording folder's tracks/, by name ("03 Snare.wav"). */
export function trackFiles(dir: string): string[] {
  const tracks = join(dir, 'tracks')
  if (!existsSync(tracks)) return []
  return readdirSync(tracks)
    .filter((name) => /^\d+ .*\.wav$/i.test(name))
    .sort()
}
