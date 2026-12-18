import { copyFile, mkdir, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'

import { backupAudioDir } from './backupAudioDir'
import { mixingLogger } from '../../logger'
import { listRecordings } from '../listRecordings'
import { trackPath } from '../recordingPaths'

const sizeOf = (file: string) =>
  stat(file).then(
    (info) => info.size,
    () => null,
  )

/**
 * Copies the finished recordings' tracks into the local backup folder, each file once (a track never changes after
 * its recording ends): the notes and analyses travel in the database, the audio only here, and only when chosen.
 * A recording deleted later keeps its copy in the backup.
 */
export async function backupRecordingAudio(
  backupDir: string,
): Promise<{ copied: number; bytes: number }> {
  let copied = 0
  let bytes = 0
  for (const recording of listRecordings()) {
    if (recording.status !== 'done' && recording.status !== 'interrupted')
      continue
    const target = backupAudioDir(backupDir, recording.id)
    await mkdir(target, { recursive: true })
    for (const track of recording.tracks) {
      const source = trackPath(recording, track)
      const size = await sizeOf(source)
      if (size === null) continue
      const copy = join(target, basename(source))
      if ((await sizeOf(copy)) === size) continue
      await copyFile(source, copy)
      copied++
      bytes += size
    }
  }
  if (copied) mixingLogger.info('Recordings audio backed up', { copied, bytes })
  return { copied, bytes }
}
