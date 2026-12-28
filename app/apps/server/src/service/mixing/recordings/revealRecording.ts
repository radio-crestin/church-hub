import { getRecording } from './getRecording'
import { recordingFolder } from './recordingFolder'
import { openInFileManager } from '../../../utils/openInFileManager'
import { toErrorMessage } from '../../../utils/toErrorMessage'
import { MixingConflictError } from '../console/mixingErrors'
import { mixingLogger } from '../logger'
import { text } from '../planText/planText'

/**
 * Opens the folder with the recording's sound in Finder, Explorer or the file manager on the computer running Church
 * Hub; `open: false` only says where it is.
 */
export async function revealRecording(id: string, open: boolean) {
  const place = recordingFolder(getRecording(id))
  if (!open) return place
  try {
    await openInFileManager(place.folder)
  } catch (error) {
    const { folder } = place
    const why = toErrorMessage(error)
    mixingLogger.warn("Could not open a recording's folder", { folder, why })
    throw new MixingConflictError(
      `Could not open ${folder}: ${why}`,
      text('recordingFolder.failed', { folder, why }),
    )
  }
  return place
}
