import { basename } from 'node:path'

import { probeAudio } from './probeAudio'
import type { AudioInfo, ParsedSession } from './types'
import { mixingLogger } from '../../logger'
import { type PlanText, text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'

/** Every found file's format; a file nobody can read is warned about and counts as missing. */
export async function probeSessionFiles(
  session: ParsedSession,
  warnings: PlanText[],
): Promise<Map<string, AudioInfo>> {
  const infos = new Map<string, AudioInfo>()
  const files = new Set(
    session.tracks.flatMap((t) =>
      t.clips.flatMap((c) => (c.file ? [c.file] : [])),
    ),
  )
  for (const file of files) {
    try {
      infos.set(file, await probeAudio(file))
    } catch (error) {
      mixingLogger.debug('Import: a file not read', {
        file,
        error: String(error),
      })
      warnings.push(
        text('import.warning.unreadable', {
          file: basename(file),
          detail: rawText((error as Error).message),
        }),
      )
    }
  }
  for (const track of session.tracks) {
    for (const clip of track.clips)
      if (clip.file && !infos.has(clip.file)) delete clip.file
  }
  return infos
}
