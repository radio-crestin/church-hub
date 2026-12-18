import { listSoundNotes } from '../../notes'
import { listPerformerSettings, type Performer } from '../../performers'

/** A performer in a list: their profile, how many notes and the latest, when their settings were last saved. */
export function performerBrief(performer: Performer) {
  const notes = listSoundNotes({ performerId: performer.id })
  const saved = listPerformerSettings(performer.id)[0]
  return {
    ...performer,
    noteCount: notes.length,
    ...(notes.length > 0 && { latestNote: notes[notes.length - 1] }),
    ...(saved && { lastSaved: new Date(saved.savedAt).toISOString() }),
  }
}
