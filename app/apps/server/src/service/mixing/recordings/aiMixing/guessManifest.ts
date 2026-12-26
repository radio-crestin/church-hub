import { statSync } from 'node:fs'
import { basename } from 'node:path'

import { FOLDER_NAME } from './isRecordingFolder'
import { type AiMixingManifest, manifestSchema } from './manifestSchema'
import { trackFiles } from './trackFiles'

/** What a recording's folder says by itself, its details file lost: when, from its name, and its tracks, from theirs. */
export function guessManifest(dir: string): AiMixingManifest {
  const at = FOLDER_NAME.exec(basename(dir))
  const createdAt = at
    ? `${at[1]}T${at[2]}:${at[3]}:${at[4]}.000Z`
    : statSync(dir).mtime.toISOString()
  const tracks = trackFiles(dir).map((file) => {
    const index = Number.parseInt(file, 10)
    const name = file.replace(/^\d+ /, '').replace(/\.wav$/i, '')
    return { index, channel: index, input: '', name, file: `tracks/${file}` }
  })
  return { ...manifestSchema.parse({ createdAt }), tracks }
}
