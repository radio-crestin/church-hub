import { findSignalSession } from './signalSessionStore'
import type { SignalSession } from './types'
import { MixingInputError } from '../../console/mixingErrors'

/** A live session, or an error that says why there is none. */
export function getSignalSession(id: string): SignalSession {
  const session = findSignalSession(id)
  if (!session)
    throw new MixingInputError(
      `No signal page ${id}: it expired or was never made (signal_phone_start makes one)`,
    )
  return session
}
