import { PLAYBOOK_ID } from './constants'
import { MixingInputError } from '../console/mixingErrors'

/** The id, or a MixingInputError when it can't be one. */
export function checkPlaybookId(id: string): string {
  if (!PLAYBOOK_ID.test(id)) {
    throw new MixingInputError(
      `"${id}" is not a playbook id (lowercase letters, digits and dashes)`,
    )
  }
  return id
}
