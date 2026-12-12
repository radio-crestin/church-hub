import { rm } from 'node:fs/promises'
import { join } from 'node:path'

import { HLS_HEADERS } from './headers'
import { segmentCues } from './segmentCues'
import { videoNameOf, vttNameOf } from './segmentNames'
import type { HlsUpload } from './types'
import { hlsDirOf } from '../../stream-session'
import type { HlsSegment } from '../playlist/types'
import { readFirstPts } from '../subtitles/readFirstPts'
import { renderVtt } from '../subtitles/renderVtt'

/**
 * Puts a segment's video in the bucket and deletes it here. The first
 * one's PTS sets the subtitles' 0:00; each one's size, the peak bandwidth.
 */
async function uploadVideo(upload: HlsUpload, segment: HlsSegment) {
  const path = join(hlsDirOf(upload.session), videoNameOf(segment))
  const file = Bun.file(path)
  if (upload.videoUploaded === 0) {
    upload.firstPts = readFirstPts(await file.bytes())
  }
  await upload.bucket.write(
    `video/${videoNameOf(segment)}`,
    file,
    HLS_HEADERS.segment,
  )
  const bandwidth = (file.size * 8) / Math.max(segment.duration, 0.001)
  upload.peakBandwidth = Math.max(upload.peakBandwidth, bandwidth)
  upload.videoUploaded++
  await rm(path, { force: true })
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
    renderVtt(segmentCues(upload, index), upload.firstPts),
    HLS_HEADERS.vttSegment,
  )
  upload.uploaded = index + 1
}
