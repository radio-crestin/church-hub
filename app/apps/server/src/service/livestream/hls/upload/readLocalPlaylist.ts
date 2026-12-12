import { join } from 'node:path'

import { hlsDirOf, type StreamSession } from '../../stream-session'
import { parseMediaPlaylist } from '../playlist/parseMediaPlaylist'
import type { MediaPlaylist } from '../playlist/types'

/** The stream engine's playlist on this PC, or null until it is written. */
export async function readLocalPlaylist(
  session: StreamSession,
): Promise<MediaPlaylist | null> {
  const file = Bun.file(join(hlsDirOf(session), 'index.m3u8'))
  if (!(await file.exists())) return null
  return parseMediaPlaylist(await file.text())
}
