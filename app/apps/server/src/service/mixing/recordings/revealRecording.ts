import { execFile } from 'node:child_process'

import { getRecording } from './getRecording'
import { recordingDir } from './recordingPaths'
import { mixingLogger } from '../logger'

/** Opens the recording's folder in Finder, Explorer or the file manager on the computer running Church Hub. */
export async function revealRecording(id: string): Promise<string> {
  const dir = recordingDir(getRecording(id).id)
  const [command, args] =
    process.platform === 'darwin'
      ? ['open', [dir]]
      : process.platform === 'win32'
        ? ['explorer', [dir]]
        : ['xdg-open', [dir]]
  await new Promise<void>((resolve, reject) => {
    execFile(command, args, { timeout: 10_000, windowsHide: true }, (error) => {
      // Explorer exits with 1 even when it opened the folder.
      if (error && process.platform !== 'win32') {
        mixingLogger.warn('Could not open a recording folder', {
          dir,
          error: error.message,
        })
        reject(new Error(`Could not open ${dir}: ${error.message}`))
      } else resolve()
    })
  })
  return dir
}
