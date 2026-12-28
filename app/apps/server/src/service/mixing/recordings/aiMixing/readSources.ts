import { sourceKey } from './sourceKey'
import type { HeardBefore, SourceRecording } from './types'
import { runAnalysis } from '../analysis/runAnalysis'

/** What was found in each recording since the server started: a silent one is read whole, once. */
const heard: HeardBefore = {}

/** AI Mixing's recordings (listSources), read in a helper: hundreds of files, a silent one to its end. */
export async function readSources(folder?: string): Promise<SourceRecording[]> {
  const sources = await runAnalysis({ kind: 'sources', folder, heard })
  for (const source of sources) {
    if (source.tracks.length) heard[sourceKey(source)] = !source.noSound
  }
  return sources
}
