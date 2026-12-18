import { MixingInputError } from '../../console/mixingErrors'
import { text } from '../../planText/planText'
import { getActiveConsole } from '../../tools/getActiveConsole'

/** The chosen console's id: Host FX slots are kept per saved console. */
export function activeConsoleId(): string {
  const id = getActiveConsole().console?.id
  if (!id) {
    throw new MixingInputError(
      'No console is chosen: connect one first (osc_connect_device).',
      text('refused.noConsole'),
    )
  }
  return id
}
