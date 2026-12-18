import { findPerformer } from './findPerformer'
import { listPerformerSettings } from './listPerformerSettings'
import type { Performer } from './types'
import { voiceStart } from './voiceStart'
import { findProfile, micReport } from '../equipment'
import { listSoundNotes } from '../notes/listSoundNotes'
import { micsOf, type SingWhen, type Stage } from '../stage'

/** Lead first, then rapper, speaker, backing, choir, players. */
const ROLE_ORDER = [
  'lead-vocal',
  'rapper',
  'speaker',
  'backing-vocal',
  'choir',
  'instrumentalist',
]

/** A mic a singer sings into, with its channel and its library profile. */
function vocalMic(stage: Stage, micId: string) {
  const mic = stage.mics.find((m) => m.id === micId)
  if (!mic) return []
  const library = mic.profileId ? findProfile(mic.profileId, 'mic') : null
  return [
    {
      micId: mic.id,
      name: mic.name,
      ...(mic.model && { model: mic.model }),
      ...(mic.input && { channel: mic.input.channel }),
      ...(library?.kind === 'mic' && {
        profile: micReport(library, mic.pattern),
      }),
    },
  ]
}

/**
 * The performers on a stage who sing for this song or event (the usual
 * ones, and whoever stands in), each with their voice, mics, starting
 * point, sound notes and the settings saved for them last.
 */
export function stageSingers(
  stage: Stage,
  when: SingWhen,
  bandId: string | undefined,
  noteLimit: number,
) {
  const ids = new Set([
    ...stage.performers.map((l) => l.performerId),
    ...stage.singerChanges
      .filter(
        (c) =>
          (when.song && c.song === when.song) ||
          (when.event && c.event === when.event),
      )
      .map((c) => c.performerId),
  ])
  return [...ids]
    .flatMap((id) => {
      const p = findPerformer(id)
      return p ? [p] : []
    })
    .filter(
      (p: Performer) =>
        !bandId ||
        p.bandIds.includes(bandId) ||
        micsOf(stage, p.id, when).length > 0,
    )
    .map((performer) => {
      const rank = (s: { roomId: string | null; song: string | null }) =>
        (s.roomId === stage.roomId ? 2 : 0) +
        (when.song && s.song === when.song ? 1 : 0)
      return {
        name: performer.name,
        role: performer.role,
        performer,
        mics: micsOf(stage, performer.id, when).flatMap((id) =>
          vocalMic(stage, id),
        ),
        start: voiceStart(performer),
        notes: listSoundNotes({ performerId: performer.id, limit: noteLimit }),
        lastSettings: listPerformerSettings(performer.id)
          .sort((a, b) => rank(b) - rank(a))
          .slice(0, 4)
          .map(({ lines: _lines, ...rest }) => rest),
      }
    })
    .sort(
      (a, b) =>
        ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) ||
        a.name.localeCompare(b.name),
    )
}
