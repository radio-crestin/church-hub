import { MixingInputError } from '../console/mixingErrors'
import type { ToolCaller } from '../mcp/types'

/** Edits that are a person's to make, in the app: an agent adds an observation saying why instead. */
export function requirePerson(caller: ToolCaller, tool: string): void {
  if (caller.kind === 'user') return
  throw new MixingInputError(
    `${tool} is the user's, in the app: agents don't edit, delete or move rows or summaries. If you disagree with a row, add a new observation saying why.`,
  )
}
