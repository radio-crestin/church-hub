import { existsSync, readdirSync } from 'node:fs'

import { analysisRecordingsDir } from './analysisRecordingsDir'

/** The kept analyser recordings' ids, newest first. */
export function listAnalysisRecordingIds(): string[] {
  const dir = analysisRecordingsDir()
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((name) => /^rec-\d+\.json$/.test(name))
    .map((name) => name.slice(0, -5))
    .sort((a, b) => Number(b.slice(4)) - Number(a.slice(4)))
}
