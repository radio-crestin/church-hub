import { requireConsoleSetup } from './store/requireConsoleSetup'
import type { ConsoleSetup } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** A setup that can still be applied (proposed, or awaiting a person's approval); MixingInputError otherwise. */
export function requireOpenSetup(setupId: string): ConsoleSetup {
  const setup = requireConsoleSetup(setupId)
  if (setup.status === 'applied' || setup.status === 'undone')
    throw new MixingInputError(
      `Console setup ${setupId} was ${setup.status} already: plan a new one with console_setup_plan`,
    )
  if (setup.status === 'superseded')
    throw new MixingInputError(
      `Console setup ${setupId} was replaced by a newer plan: apply that one, or plan again`,
    )
  return setup
}
