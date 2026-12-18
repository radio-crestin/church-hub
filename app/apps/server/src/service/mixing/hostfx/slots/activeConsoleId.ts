import { MixingInputError } from '../../console/mixingErrors'
import { getActiveConsole } from '../../tools/getActiveConsole'

/** The chosen console's id: Host FX slots are kept per saved console. */
export function activeConsoleId(): string {
  const id = getActiveConsole().console?.id
  if (!id) {
    throw new MixingInputError(
      'No console is chosen: connect one first (osc_connect_device).',
    )
  }
  return id
}
