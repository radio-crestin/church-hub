import { isBeingWritten } from './isBeingWritten'
import { ownRecordingFolders } from './ownRecordingFolders'
import type { SourceRecording, SourceState } from './types'
import { isImporting } from '../import/runningImports'
import { listRecordings } from '../listRecordings'

/** Where each recording stands, by its id. One whose import was cut short can be brought again. */
export function sourceStates(
  sources: SourceRecording[],
): Map<string, SourceState> {
  const own = new Set(ownRecordingFolders())
  const here = new Map(listRecordings().map((r) => [r.id, r]))
  const stateOf = ({ id, dir, tracks }: SourceRecording): SourceState => {
    if (isImporting(id)) return 'importing'
    const recording = here.get(id)
    if (recording && (recording.imported?.progress ?? 1) === 1) return 'here'
    if (own.has(dir) && isBeingWritten(dir)) return 'running'
    return tracks.length ? 'new' : 'silent'
  }
  return new Map(sources.map((source) => [source.id, stateOf(source)]))
}
