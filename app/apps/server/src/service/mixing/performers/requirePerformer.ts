import { findPerformer } from './findPerformer'
import { listPerformers } from './listPerformers'
import type { Performer } from './types'
import { MixingInputError } from '../console/mixingErrors'

export function requirePerformer(performerId: string): Performer {
  const performer = findPerformer(performerId)
  if (performer) return performer
  const known =
    listPerformers()
      .map((p) => p.id)
      .join(', ') || '(none)'
  throw new MixingInputError(
    `Performer "${performerId}" not found. Known performers: ${known}`,
  )
}
