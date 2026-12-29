import { connectedSession } from '../console/consoleConnection'
import type { ConsoleSession } from '../console/consoleSession'
import { MixingInputError } from '../console/mixingErrors'

/** An X Air keeps this many snapshots of its own. */
export const CONSOLE_SNAPSHOT_SLOTS = 64

export const pad2 = (n: number) => String(n).padStart(2, '0')

/**
 * The connected console's session for a snapshot slot: throws
 * MixingInputError for a slot outside 1-64 or a console without them (only
 * the X Air's are read and written here).
 */
export function consoleSnapshotSession(slot?: number): ConsoleSession {
  const session = connectedSession()
  if (session.address.kind !== 'xair') {
    throw new MixingInputError(
      session.address.kind === 'wing'
        ? 'A WING’s scenes are kept and named on the WING: Church Hub lists and loads them'
        : 'Console snapshots are an X Air’s own',
    )
  }
  if (
    slot !== undefined &&
    (!Number.isInteger(slot) || slot < 1 || slot > CONSOLE_SNAPSHOT_SLOTS)
  ) {
    throw new MixingInputError('A console snapshot slot is 1-64')
  }
  return session
}
