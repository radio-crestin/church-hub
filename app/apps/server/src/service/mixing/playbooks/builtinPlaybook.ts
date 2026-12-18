import { BUILTIN_PLAYBOOKS } from './builtinPlaybooks'
import { checkPlaybookId } from './checkPlaybookId'

/** The shipped version of a built-in, even when it was customized; null for any other id. */
export function builtinPlaybook(id: string): string | null {
  return BUILTIN_PLAYBOOKS.get(checkPlaybookId(id)) ?? null
}
