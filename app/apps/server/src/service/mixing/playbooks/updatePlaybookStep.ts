import { patchStep } from './format/patchStep'
import { renderPlaybook } from './format/renderPlaybook'
import { getPlaybook } from './getPlaybook'
import type { PlaybookAuthor, PlaybookDetail, StepPatch } from './types'
import { updatePlaybook } from './updatePlaybook'

/** Changes, adds or removes one step (see patchStep). */
export function updatePlaybookStep(
  id: string,
  patch: StepPatch,
  author: PlaybookAuthor,
): PlaybookDetail {
  const { playbook } = getPlaybook(id)
  return updatePlaybook(id, renderPlaybook(patchStep(playbook, patch)), author)
}
