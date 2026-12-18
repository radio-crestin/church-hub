import { parsePlaybook } from './format/parsePlaybook'
import type { Playbook } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** The parsed playbook, or a MixingInputError listing why it isn't one. */
export function parseValidPlaybook(markdown: string): Playbook {
  const { playbook, errors } = parsePlaybook(markdown)
  if (errors.length) {
    throw new MixingInputError(
      `Not a valid playbook:\n- ${errors.join('\n- ')}`,
    )
  }
  return playbook
}
