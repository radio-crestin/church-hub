import { join } from 'node:path'

import { recordingFoldersIn } from './recordingFoldersIn'
import { aiMixingFolders } from '../../broadcast/aiMixing/files/aiMixingFolders'

/** The recordings AI Mixing keeps on this computer. */
export function ownRecordingFolders(): string[] {
  return aiMixingFolders('data').flatMap((folder) =>
    recordingFoldersIn(join(folder, 'recordings')),
  )
}
