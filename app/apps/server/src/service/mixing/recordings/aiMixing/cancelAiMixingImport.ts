import { deleteRecording } from '../deleteRecording'
import { runningImports } from '../import/runningImports'
import { listRecordings } from '../listRecordings'

/** Stops the import from AI Mixing: the recordings already over stay, the rest are taken out. Returns those. */
export async function cancelAiMixingImport(): Promise<string[]> {
  const waiting = listRecordings()
    .filter(
      (r) =>
        r.status === 'importing' &&
        runningImports.has(r.id) &&
        r.imported?.format === 'aiMixing',
    )
    .map((r) => r.id)
  await Promise.all(waiting.map(deleteRecording))
  return waiting
}
