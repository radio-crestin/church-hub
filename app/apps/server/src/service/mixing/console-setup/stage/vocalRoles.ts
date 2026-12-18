import type { PerformerRole } from '../../performers'
import type { InputRole } from '../types'

/** A performer's role → the input role of the channel they sing on. */
export const VOCAL_ROLE: Partial<Record<PerformerRole, InputRole>> = {
  'lead-vocal': 'lead-vocal',
  rapper: 'lead-vocal',
  'backing-vocal': 'backing-vocal',
  choir: 'backing-vocal',
  speaker: 'speech',
}

/** The way back: a vocal channel's role → the role of the performer who sings on it. */
export function performerRoleOf(
  role: InputRole | undefined,
): PerformerRole | undefined {
  if (role === 'lead-vocal' || role === 'backing-vocal') return role
  return role === 'speech' ? 'speaker' : undefined
}
