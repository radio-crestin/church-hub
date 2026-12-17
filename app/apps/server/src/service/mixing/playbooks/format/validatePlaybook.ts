import { PLAYBOOK_ID } from '../constants'
import type { Playbook } from '../types'

/** Why a parsed playbook can't be followed; empty when it can. */
export function validatePlaybook(
  playbook: Playbook,
  hasStepsSection: boolean,
): string[] {
  const errors: string[] = []
  if (!playbook.name) {
    errors.push('Frontmatter needs a name (the playbook id, e.g. "line-check")')
  } else if (!PLAYBOOK_ID.test(playbook.name)) {
    errors.push(
      `name "${playbook.name}" must be lowercase letters, digits and dashes`,
    )
  }
  if (!playbook.title) errors.push('Frontmatter needs a title')
  if (!playbook.description) errors.push('Frontmatter needs a description')
  if (!hasStepsSection) errors.push('Needs a "## Steps" section')
  else if (playbook.steps.length === 0) {
    errors.push('"## Steps" needs numbered steps ("### 1. Title")')
  }
  playbook.steps.forEach((step, i) => {
    if (step.number !== i + 1) {
      errors.push(
        `Step ${i + 1} is numbered ${step.number}; number the steps 1, 2, 3…`,
      )
    }
    if (!step.title) errors.push(`Step ${step.number} needs a title`)
    if (!step.agent) {
      errors.push(
        `Step ${step.number} needs an "**Agent:**" line saying what the agent does`,
      )
    }
  })
  return errors
}
