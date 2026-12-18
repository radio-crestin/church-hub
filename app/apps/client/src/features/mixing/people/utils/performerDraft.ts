import type {
  MonitorPreferences,
  Performer,
  PerformerRole,
  VoiceProfile,
} from '../types'

/** What the performer editor holds while it is open. */
export interface PerformerDraft {
  id: string | null
  name: string
  role: PerformerRole
  userId: number | null
  voice: VoiceProfile
  monitor: MonitorPreferences
  notes: string
}

/** A performer as the editor starts it; a new one sings lead. */
export function performerDraft(performer: Performer | null): PerformerDraft {
  return {
    id: performer?.id ?? null,
    name: performer?.name ?? '',
    role: performer?.role ?? 'lead-vocal',
    userId: performer?.userId ?? null,
    voice: performer?.voice ?? {},
    monitor: performer?.monitor ?? {},
    notes: performer?.notes ?? '',
  }
}

const text = (value: string | undefined) => value?.trim() || null

/** performer_set's input: every field given, an empty one as null so it is cleared. */
export function performerInput(draft: PerformerDraft) {
  const { voice, monitor } = draft
  return {
    ...(draft.id && { id: draft.id }),
    name: draft.name.trim(),
    role: draft.role,
    userId: draft.userId,
    voice: {
      type: voice.type ?? null,
      level: voice.level ?? null,
      problems: voice.problems?.length ? voice.problems : null,
      problemNotes: text(voice.problemNotes),
      micDistance: voice.micDistance ?? null,
      movesAround: voice.movesAround ?? null,
      techniqueNotes: text(voice.techniqueNotes),
    },
    monitor: {
      kind: monitor.kind ?? null,
      bus: monitor.bus ?? null,
      wants: text(monitor.wants),
    },
    notes: text(draft.notes),
  }
}
