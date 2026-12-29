import { importHold } from './importHold'
import { readSources } from './readSources'
import { sourceStates } from './sourceStates'
import { KEEP_FREE_BYTES } from './startAiMixingImport'
import { diskSpace } from '../diskSpace'
import { defaultRecordingName } from '../recordingNames'

/** AI Mixing's recordings as the app lists them: what each is, what it lacks, whether it can come, and the space. */
export async function scanSources(folder?: string) {
  const sources = await readSources(folder)
  const states = sourceStates(sources)
  return {
    recordings: sources.map(({ id, manifest, ...source }) => {
      const createdAt = manifest.createdAt ?? new Date().toISOString()
      return {
        id,
        name: manifest.name.trim() || defaultRecordingName(new Date(createdAt)),
        createdAt,
        durationMs: source.durationMs,
        tracks: source.tracks.length,
        notes: source.notes.length,
        bytes: source.bytes,
        state: states.get(id),
        missing: source.missing,
        noSound: source.noSound,
        interrupted: manifest.status !== 'done',
      }
    }),
    /** What can be used here, the space Church Hub leaves free taken off. */
    freeBytes: Math.max(0, diskSpace().freeBytes - KEEP_FREE_BYTES),
    hold: importHold(),
  }
}
