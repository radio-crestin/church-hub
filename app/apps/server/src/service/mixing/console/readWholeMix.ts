import type { ConsoleSession } from './consoleSession'
import { readKeepingChanges } from './readKeepingChanges'
import { type ConsoleValues, readStripValues } from './readStripValues'

/** On a network that drops in every one of these, the console counts as not answering, and is read again soon. */
const TRIES = 3

/**
 * Every strip's values as the console has them now. A read during which the
 * network dropped, or the console ended the connection its changes come
 * over, is made again: a change may have got lost. They are heard before
 * each read begins, so none made from then on is missed. `wasGone`: the
 * console was away before. Throws when it stops answering, or that happens
 * in each read.
 */
export async function readWholeMix(
  session: ConsoleSession,
  wasGone: boolean,
): Promise<ConsoleValues> {
  for (let tries = 0; tries < TRIES; tries++) {
    await session.driver.listen?.(wasGone || tries > 0)
    let isWhole = false
    const values = await readKeepingChanges(session, async () => {
      const read = await readStripValues(session.driver, session.address.kind)
      isWhole = read.isWhole
      return read.values
    })
    if (isWhole) return values
  }
  throw new Error(`The connection dropped in each of ${TRIES} reads`)
}
