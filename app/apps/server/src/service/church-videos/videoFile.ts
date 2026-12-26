import { mkdir, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import type { HubVideo } from './types'

const VIDEO_FILE = 'video.json'

/** A stream's video as this PC publishes it, kept in the stream's folder until the hub has its last state. */
export interface VideoFile {
  video: HubVideo
  /** The hub has the video as it is here. */
  isPublished: boolean
  /** Checked before the hub first heard of it: its address leads to no other video. */
  isAlone: boolean
}

export const videoFilePathOf = (localDir: string) => join(localDir, VIDEO_FILE)

/** Written through a temp file and a rename, so a crash never leaves half of it. */
export async function saveVideoFile(localDir: string, file: VideoFile) {
  const path = videoFilePathOf(localDir)
  await mkdir(localDir, { recursive: true })
  await writeFile(`${path}.tmp`, JSON.stringify(file))
  await rename(`${path}.tmp`, path)
}
