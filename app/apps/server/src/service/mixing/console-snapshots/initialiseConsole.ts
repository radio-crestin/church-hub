import { consoleSnapshotSession } from './consoleSnapshotSession'
import { type ConsoleRewrite, rewriteConsole } from './rewriteConsole'
import { inConsoleTurn } from '../changes/consoleTurn'
import { getMixingStatus } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import type { MixWriter } from '../tools/types'

/** The reason an initialise's changes are logged with. */
export const INITIALISE_REASON = 'console-initialise'

/**
 * X AIR Edit's Initialize: the console back to its factory mix. Only with
 * `confirmName` equal to the mixer's name (typed by the person, or given by
 * an agent the person asked). A backup is kept first and what changed is
 * logged as one group, so one Undo puts the mix back.
 */
export function initialiseConsole(
  confirmName: unknown,
  writer: Pick<MixWriter, 'source' | 'userId' | 'agent'>,
): Promise<ConsoleRewrite> {
  return inConsoleTurn(async () => {
    const session = consoleSnapshotSession()
    const name = getMixingStatus().console?.name ?? ''
    if (typeof confirmName !== 'string' || confirmName.trim() !== name) {
      throw new MixingInputError(
        `Initialising resets the whole console: confirm it with the mixer's name (${name})`,
      )
    }
    return rewriteConsole(session, {
      backupName: `Before initialising ${name}`,
      reason: INITIALISE_REASON,
      writer,
      run: async () => {
        await session.driver.setParameter('/-action/initall', 1, {
          confirmed: true,
        })
      },
    })
  })
}
