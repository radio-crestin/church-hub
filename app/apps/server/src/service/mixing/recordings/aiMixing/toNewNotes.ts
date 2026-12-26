import type { SourceRecording } from './types'
import type { RecordingNote } from '../types'

/** AI Mixing's notes on a recording, at their moments. One about a track whose sound is lost names it instead. */
export function toNewNotes(source: SourceRecording): RecordingNote[] {
  const brought = new Set(source.tracks.map((track) => track.index))
  const names = new Map(source.manifest.tracks.map((t) => [t.index, t.name]))
  return source.notes.map((note) => {
    const track = note.track ?? null
    const lost = track !== null && !brought.has(track)
    const createdAt =
      note.createdAt ?? source.manifest.createdAt ?? new Date().toISOString()
    return {
      id: crypto.randomUUID(),
      recordingId: source.id,
      text: lost ? `${names.get(track) || track}: ${note.text}` : note.text,
      track: lost ? null : track,
      atMs: note.atMs ?? null,
      by: note.by,
      agent: null,
      pausedForMs: note.pausedForMs ?? null,
      marker: null,
      createdAt,
      editedAt: note.updatedAt ?? null,
    }
  })
}
