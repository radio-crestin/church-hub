import { mkdir, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import type { HlsUpload, HlsUploadProgress } from './types'

const PROGRESS_FILE = 'hls-upload.json'

export const progressPathOf = (localDir: string) =>
  join(localDir, PROGRESS_FILE)

/** What to keep of an upload to finish it after a restart. */
function progressOf(upload: HlsUpload): HlsUploadProgress {
  const { localDir: _, ...session } = upload.session
  const { endpoint, bucket, pathPrefix } = upload.storage
  return {
    session,
    storage: { endpoint, bucket, pathPrefix },
    hlsUrl: upload.hlsUrl,
    zeroAt: upload.zeroAt,
    uploaded: upload.uploaded,
    videoUploaded: upload.videoUploaded,
    groupPts: upload.groupPts,
    peakBandwidth: upload.peakBandwidth,
    masterBandwidth: upload.masterBandwidth,
    endedAt: upload.endedAt,
    done: upload.done,
  }
}

/**
 * Writes the upload's progress next to its files, through a temp file and
 * a rename, so a crash never leaves half of it.
 */
export async function saveUploadProgress(upload: HlsUpload): Promise<void> {
  const path = progressPathOf(upload.session.localDir)
  await mkdir(upload.session.localDir, { recursive: true })
  await writeFile(`${path}.tmp`, JSON.stringify(progressOf(upload)))
  await rename(`${path}.tmp`, path)
}

/** The progress kept in a stream's folder, or null when it has none. */
export async function readUploadProgress(
  localDir: string,
): Promise<HlsUploadProgress | null> {
  const file = Bun.file(progressPathOf(localDir))
  if (!(await file.exists())) return null
  return (await file.json()) as HlsUploadProgress
}
