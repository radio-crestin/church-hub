import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
} from 'node:fs'
import { extname, join } from 'node:path'

import { obsSyncDir } from './obsSyncDir'
import { MixingConflictError } from '../../console/mixingErrors'

const CLIPS_KEPT = 5

/** The test clip moves out of the user's recordings into Church Hub's; only the last few are kept. */
export function keepClip(file: string, runId: string): string {
  if (!existsSync(file)) {
    throw new MixingConflictError(
      `OBS saved the test recording at ${file}, which this computer can't read: the sync test needs OBS on the computer that runs Church Hub.`,
    )
  }
  const dir = join(obsSyncDir(), 'clips')
  mkdirSync(dir, { recursive: true })
  const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-')
  const target = join(dir, `${stamp}-${runId.slice(0, 6)}${extname(file)}`)
  try {
    renameSync(file, target)
  } catch {
    // Another disk: copy, then remove the original.
    copyFileSync(file, target)
    rmSync(file, { force: true })
  }
  const clips = readdirSync(dir).sort().reverse()
  for (const old of clips.slice(CLIPS_KEPT)) {
    rmSync(join(dir, old), { force: true })
  }
  return target
}
