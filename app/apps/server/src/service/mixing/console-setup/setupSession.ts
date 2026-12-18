import type { ConsoleSetup } from './types'
import { connectedSession } from '../console/consoleConnection'
import type { ConsoleSession } from '../console/consoleSession'
import { MixingInputError } from '../console/mixingErrors'

/** The connected console, when it is the kind the setup was planned on; MixingInputError otherwise. */
export function setupSession(setup: ConsoleSetup): ConsoleSession {
  const session = connectedSession()
  if (session.address.kind !== setup.consoleKind)
    throw new MixingInputError(
      `Console setup ${setup.id} was planned on a ${setup.consoleKind} console and a ${session.address.kind} is connected: plan again`,
    )
  return session
}
