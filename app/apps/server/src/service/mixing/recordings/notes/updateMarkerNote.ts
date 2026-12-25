import { MixingInputError } from '../../console/mixingErrors'
import { upsertLocator } from '../../locators/upsertLocator'
import type { RecordingNote } from '../types'

/** Changes a marker from the recording it is in: its note (the same one Changes shows) or its place in the recording. */
export function updateMarkerNote(
  note: RecordingNote,
  marker: NonNullable<RecordingNote['marker']>,
  change: { text?: string; track?: number | null; atMs?: number | null },
): RecordingNote {
  if (typeof change.track === 'number') {
    throw new MixingInputError('A marker is about the whole mix, not a track.')
  }
  const saved = upsertLocator({
    id: marker.id,
    note: change.text,
    recordingAtMs: change.atMs,
  })
  return { ...note, text: saved.note, atMs: saved.recordingAtMs }
}
