import { existsSync } from 'node:fs'
import { copyFile, mkdir } from 'node:fs/promises'
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
} from 'node:path'

import { backupAudioDir } from './backupAudioDir'
import { mixingLogger } from '../../logger'
import { listRecordings } from '../listRecordings'
import { recordingDir, trackPath } from '../recordingPaths'

/** True when `file` is inside `dir` (not `dir` itself, not beside it through `..`). */
function inside(dir: string, file: string): boolean {
  const rel = relative(resolve(dir), resolve(file))
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

/**
 * After a restore from a local backup folder: each recording's tracks missing on this computer come back from the
 * audio the backup kept, if it kept it. The restored database is not trusted: a recording whose id or track would
 * land outside its own folder in the recordings folder (a crafted backup, a file an import used in place) is skipped
 * and logged. Returns how many files came back; `onProgress` hears the recordings gone through, of how many.
 */
export async function restoreRecordingAudio(
  backupDir: string,
  onProgress: (done: number, total: number) => void,
): Promise<number> {
  if (!existsSync(backupAudioDir(backupDir))) return 0
  let restored = 0
  const recordings = listRecordings()
  for (const [index, recording] of recordings.entries()) {
    onProgress(index, recordings.length)
    let dir: string
    try {
      dir = recordingDir(recording.id)
    } catch (error) {
      mixingLogger.warn('A restored recording has an id outside the folder', {
        id: recording.id,
        error: String(error),
      })
      continue
    }
    for (const track of recording.tracks) {
      const target = trackPath(recording, track)
      if (!inside(dir, target)) {
        mixingLogger.warn('A restored track is outside its recording', {
          id: recording.id,
          file: track.file,
        })
        continue
      }
      if (existsSync(target)) continue
      const copy = join(
        backupAudioDir(backupDir, recording.id),
        basename(target),
      )
      if (!existsSync(copy)) continue
      await mkdir(dirname(target), { recursive: true })
      await copyFile(copy, target)
      restored++
    }
  }
  if (restored)
    mixingLogger.info('Recordings audio restored from the backup', { restored })
  return restored
}
