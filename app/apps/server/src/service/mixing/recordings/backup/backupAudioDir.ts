import { join } from 'node:path'

/** Where a local backup folder keeps the recordings' audio, one folder per recording. */
export function backupAudioDir(
  backupDir: string,
  recordingId?: string,
): string {
  const root = join(backupDir, 'church-hub-recordings')
  return recordingId ? join(root, recordingId) : root
}
