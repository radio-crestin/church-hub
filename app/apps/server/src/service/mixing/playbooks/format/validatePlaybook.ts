import { MIXER_KINDS } from '../../mixers/mixerKinds'
import { isPlaybookCheckId, PLAYBOOK_CHECK_IDS } from '../checks/checkIds'
import { PLAYBOOK_ID } from '../constants'
import { isStepPlace, STEP_PLACES } from '../stepPlaces'
import type { Playbook, PlaybookStep } from '../types'

const CADENCES = ['once', 'week', 'day']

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
  if (playbook.cadence && !CADENCES.includes(playbook.cadence)) {
    errors.push('cadence is "once", "week" or "day"')
  }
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
    errors.push(...stepFieldErrors(step))
    if (!step.agent) {
      errors.push(
        `Step ${step.number} needs an "**Agent:**" line saying what the agent does`,
      )
    }
  })
  return errors
}

/** A step's Mixer, Check, Opens and Playbook fields that name nothing known. */
function stepFieldErrors(step: PlaybookStep): string[] {
  const errors: string[] = []
  const at = `Step ${step.number}`
  if (step.mixer && !MIXER_KINDS.includes(step.mixer)) {
    errors.push(`${at}: **Mixer:** is "console" or "virtual"`)
  }
  if (step.check && !isPlaybookCheckId(step.check)) {
    errors.push(`${at}: **Check:** is one of ${PLAYBOOK_CHECK_IDS.join(', ')}`)
  }
  if (step.opens && !isStepPlace(step.opens)) {
    errors.push(`${at}: **Opens:** is one of ${STEP_PLACES.join(', ')}`)
  }
  if (step.playbook && !PLAYBOOK_ID.test(step.playbook)) {
    errors.push(`${at}: **Playbook:** is a playbook id, as in "line-check"`)
  }
  return errors
}
