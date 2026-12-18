import { basename } from 'node:path'

import { describeTakes } from './describeTakes'
import { probeSessionFiles } from './probeSessionFiles'
import { readSession } from './readSession'
import type { ReadSession } from './types'
import { MixingInputError } from '../../console/mixingErrors'

/** A session read, its files probed and its takes described, before a take is chosen. */
export async function readAndProbe(
  target: string,
  mediaFolders: string[],
): Promise<ReadSession> {
  const full = await readSession(target, mediaFolders)
  const warnings = [...full.warnings]
  const infos = await probeSessionFiles(full, warnings)
  if (full.tracks.length === 0) {
    throw new MixingInputError(
      `No audio tracks in ${basename(target)}${full.skipped.length ? ` (left out: ${full.skipped.join(', ')})` : ''}.`,
    )
  }
  return { full, infos, warnings, takes: await describeTakes(full, infos) }
}
