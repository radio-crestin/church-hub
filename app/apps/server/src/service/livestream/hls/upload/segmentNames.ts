import { basename } from 'node:path'

import type { HlsSegment } from '../playlist/types'

/** The segment's file name, here and in the bucket's video/ folder. */
export const videoNameOf = (segment: HlsSegment) => basename(segment.uri)

/** Its subtitles' name in subtitles/: `segment_00000.vtt`. */
export const vttNameOf = (segment: HlsSegment) =>
  `${videoNameOf(segment).replace(/\.[^.]*$/, '')}.vtt`
