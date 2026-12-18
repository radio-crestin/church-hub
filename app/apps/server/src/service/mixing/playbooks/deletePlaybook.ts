import { builtinPlaybook } from './builtinPlaybook'
import { deleteStoredPlaybook } from './deleteStoredPlaybook'
import { MixingInputError } from '../console/mixingErrors'

/** Deletes a user's playbook. A built-in can't be deleted, only reset. */
export function deletePlaybook(id: string): void {
  if (builtinPlaybook(id)) {
    throw new MixingInputError(
      `"${id}" is built in; reset it instead of deleting it`,
    )
  }
  if (!deleteStoredPlaybook(id)) {
    throw new MixingInputError(`No playbook "${id}"`)
  }
}
