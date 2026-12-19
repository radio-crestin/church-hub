import { parseSteps } from './parseSteps'
import { type FieldValue, splitFrontmatter } from './splitFrontmatter'
import { splitSections } from './splitSections'
import { validatePlaybook } from './validatePlaybook'
import type { ParsedPlaybook, PlaybookCadence } from '../types'

/**
 * A playbook's markdown read into its parts:
 *
 *   ---
 *   name: line-check
 *   title: Line check
 *   description: One line on what it does
 *   equipment:
 *     - The console, connected in Church Hub
 *   estimated-time: 10 min
 *   cadence: day   (optional: once | week | day, how long its marks last)
 *   ---
 *   Intro: what it is for, rules for the whole run.
 *
 *   ## Steps
 *
 *   ### 1. Connect to the console
 *   **Mixer:** console        (optional: console | virtual)
 *   **Check:** console-connected  (optional: PLAYBOOK_CHECK_IDS)
 *   **Opens:** settings/devices   (optional: STEP_PLACES)
 *   **Playbook:** line-check  (optional: a playbook going deeper)
 *   **Agent:** what the agent does.
 *   **User:** what the user must do (optional; the agent asks and waits).
 *
 * Pure: the client can render playbooks with it too.
 */
export function parsePlaybook(markdown: string): ParsedPlaybook {
  const { fields, body } = splitFrontmatter(markdown)
  const { intro, stepsText, outro } = splitSections(body)
  const estimatedTime = scalar(fields.get('estimated-time'))
  // Kept as written: validatePlaybook names a value it doesn't know.
  const cadence = scalar(fields.get('cadence')) as PlaybookCadence
  const playbook = {
    name: scalar(fields.get('name')),
    title: scalar(fields.get('title')),
    description: scalar(fields.get('description')),
    equipment: list(fields.get('equipment')),
    ...(estimatedTime && { estimatedTime }),
    ...(cadence && { cadence }),
    intro,
    steps: parseSteps(stepsText),
    outro,
  }
  return { playbook, errors: validatePlaybook(playbook, stepsText !== null) }
}

function scalar(value: FieldValue | undefined): string {
  if (value === undefined) return ''
  return Array.isArray(value) ? value.join(', ') : value
}

function list(value: FieldValue | undefined): string[] {
  if (value === undefined) return []
  return Array.isArray(value) ? value : [value]
}
