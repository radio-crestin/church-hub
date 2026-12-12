import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { HLS_PLAYLIST } from './teeOutputArgs'

/** Ends the stream's playlist (EXT-X-ENDLIST) once FFmpeg is done with it. */
export function appendEndList(hlsDir: string): void {
  const playlist = join(hlsDir, HLS_PLAYLIST)
  if (!existsSync(playlist)) return
  if (readFileSync(playlist, 'utf8').includes('#EXT-X-ENDLIST')) return
  appendFileSync(playlist, '#EXT-X-ENDLIST\n')
}
