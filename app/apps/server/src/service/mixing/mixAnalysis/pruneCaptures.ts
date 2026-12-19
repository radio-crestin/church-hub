import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { capturesDir } from './capturePaths'
import { captureIds } from './captures'
import { mixingLogger } from '../logger'

/** Deletes the capture folders no kept capture uses (older ones, ones from before a restart). */
export function pruneCaptures(): void {
  const root = capturesDir()
  if (!existsSync(root)) return
  const kept = captureIds()
  for (const entry of readdirSync(root)) {
    if (kept.has(entry)) continue
    try {
      rmSync(join(root, entry), { recursive: true, force: true })
    } catch (error) {
      mixingLogger.warn('A capture folder could not be deleted', {
        entry,
        error: String(error),
      })
    }
  }
}
