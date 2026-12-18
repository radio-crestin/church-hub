import { existsSync } from 'node:fs'
import { copyFile, mkdir } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'

import { backupAudioDir } from './backupAudioDir'
import { mixingLogger } from '../../logger'
import { listRecordings } from '../listRecordings'
import { trackPath } from '../recordingPaths'

/**
 * After a restore from a local backup folder: each recording's tracks missing on this computer come back from the
 * audio the backup kept, if it kept it. Returns how many files came back.
 */
export async function restoreRecordingAudio(
  backupDir: string,
): Promise<number> {
  if (!existsSync(backupAudioDir(backupDir))) return 0
  let restored = 0
  for (const recording of listRecordings()) {
    for (const track of recording.tracks) {
      const target = trackPath(recording, track)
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
