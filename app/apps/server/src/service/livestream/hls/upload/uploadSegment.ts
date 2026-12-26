import { join } from 'node:path'

import { HLS_HEADERS } from './headers'
import { removeQuietly } from './removeQuietly'
import { segmentCues, timestampMapOf } from './segmentCues'
import { videoNameOf, vttNameOf } from './segmentNames'
import type { HlsUpload } from './types'
import { uploadPoster } from './uploadPoster'
import { saveUploadProgress } from './uploadProgress'
import { hlsDirOf } from '../../stream-session'
import { runStartOf } from '../playlist/runStartOf'
import type { HlsSegment } from '../playlist/types'
import { readFirstPts } from '../subtitles/readFirstPts'
import { renderVtt } from '../subtitles/renderVtt'

/**
 * Puts a segment's video in the bucket, notes it, then deletes it here. A
 * run's first segment gives the PTS its subtitles map to; each one's size,
 * the peak bandwidth.
 */
async function uploadVideo(upload: HlsUpload, segment: HlsSegment) {
  const index = upload.videoUploaded
  const path = join(hlsDirOf(upload.session), videoNameOf(segment))
  const file = Bun.file(path)
  const segments = upload.playlist?.segments ?? []
  if (runStartOf(segments, index) === index) {
    upload.groupPts[index] = readFirstPts(await file.bytes())
  }
  await upload.bucket.write(
    `video/${videoNameOf(segment)}`,
    file,
    HLS_HEADERS.segment,
  )
  const bandwidth = (file.size * 8) / Math.max(segment.duration, 0.001)
  upload.peakBandwidth = Math.max(upload.peakBandwidth, bandwidth)
  upload.videoUploaded = index + 1
  await saveUploadProgress(upload)
  await uploadPoster(upload, index, path)
  await removeQuietly(path)
}

/**
 * Puts the next segment in the bucket: its video (once, even when its
 * subtitles have to be tried again), then its subtitles.
 */
export async function uploadSegment(upload: HlsUpload): Promise<void> {
  const index = upload.uploaded
  const segment = upload.playlist?.segments[index]
  if (!segment) throw new Error(`No segment ${index} to upload`)
  if (upload.videoUploaded === index) await uploadVideo(upload, segment)
  await upload.bucket.write(
    `subtitles/${vttNameOf(segment)}`,
    renderVtt(segmentCues(upload, index), timestampMapOf(upload, index)),
    HLS_HEADERS.vttSegment,
  )
  upload.uploaded = index + 1
  await saveUploadProgress(upload)
}
