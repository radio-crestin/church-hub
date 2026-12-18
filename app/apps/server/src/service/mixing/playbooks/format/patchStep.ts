import { MixingInputError } from '../../console/mixingErrors'
import type { Playbook, StepPatch } from '../types'

/**
 * The playbook with one step changed, or a step appended (number = steps + 1),
 * inserted (`insert`) or removed (`remove`). Steps are renumbered 1, 2, 3…
 */
export function patchStep(playbook: Playbook, patch: StepPatch): Playbook {
  const steps = [...playbook.steps]
  const index = patch.number - 1
  if (index < 0 || index > steps.length) {
    throw new MixingInputError(
      `No step ${patch.number}; the playbook has ${steps.length} steps`,
    )
  }
  if (patch.remove) {
    if (index === steps.length) {
      throw new MixingInputError(`No step ${patch.number} to remove`)
    }
    steps.splice(index, 1)
  } else if (patch.insert || index === steps.length) {
    if (!patch.title || !patch.agent) {
      throw new MixingInputError('A new step needs a title and an agent part')
    }
    steps.splice(index, 0, {
      number: patch.number,
      title: patch.title,
      agent: patch.agent,
      ...(patch.user && { user: patch.user }),
      ...(patch.notes && { notes: patch.notes }),
    })
  } else {
    const step = { ...steps[index]! }
    if (patch.title !== undefined) step.title = patch.title
    if (patch.agent !== undefined) step.agent = patch.agent
    if (patch.user === null) delete step.user
    else if (patch.user !== undefined) step.user = patch.user
    if (patch.notes === null) delete step.notes
    else if (patch.notes !== undefined) step.notes = patch.notes
    steps[index] = step
  }
  return { ...playbook, steps: steps.map((s, i) => ({ ...s, number: i + 1 })) }
}
