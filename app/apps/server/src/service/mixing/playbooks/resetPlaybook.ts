import { builtinPlaybook } from './builtinPlaybook'
import { deleteStoredPlaybook } from './deleteStoredPlaybook'
import { getPlaybook } from './getPlaybook'
import type { PlaybookDetail } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** A customized built-in back to the shipped version. */
export function resetPlaybook(id: string): PlaybookDetail {
  if (!builtinPlaybook(id)) {
    throw new MixingInputError(`"${id}" is not a built-in playbook`)
  }
  deleteStoredPlaybook(id)
  return getPlaybook(id)
}
