import type { SoundTarget } from '../types'

/** A sound target as the band editor holds it: the references one per line. */
export interface TargetDraft {
  genre: string
  references: string
  vocalPlace: string
  leadVsBacking: string
  notes: string
}

export function targetDraft(target: SoundTarget | undefined): TargetDraft {
  return {
    genre: target?.genre ?? '',
    references: (target?.references ?? []).join('\n'),
    vocalPlace: target?.vocalPlace ?? '',
    leadVsBacking: target?.leadVsBacking ?? '',
    notes: target?.notes ?? '',
  }
}

const text = (value: string) => value.trim() || null

/** band_set's target: every field given, an empty one as null so it is cleared. */
export function targetInput(draft: TargetDraft) {
  const references = draft.references
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  return {
    genre: text(draft.genre),
    references: references.length ? references : null,
    vocalPlace: text(draft.vocalPlace),
    leadVsBacking: text(draft.leadVsBacking),
    notes: text(draft.notes),
  }
}
