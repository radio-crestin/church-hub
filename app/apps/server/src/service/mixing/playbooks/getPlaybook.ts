import { findPlaybook } from './findPlaybook'
import type { PlaybookDetail } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** The playbook, or a MixingInputError naming where to find the ids. */
export function getPlaybook(id: string): PlaybookDetail {
  const detail = findPlaybook(id)
  if (!detail) {
    throw new MixingInputError(
      `No playbook "${id}". list_playbooks shows the ones there are.`,
    )
  }
  return detail
}
