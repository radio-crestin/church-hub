import type { ConsoleSession } from './consoleSession'
import { readKeepingChanges } from './readKeepingChanges'
import { type ConsoleValues, readStripValues } from './readStripValues'

/** On a network that always loses some answers, the last read stands: it has a value for every strip. */
const TRIES = 3

/**
 * Every strip's values as the console has them now. A read that lost an
 * answer is made again: a change made on the console may have got lost with
 * it. Its changes are heard before each read begins, so none made from then
 * on is missed. `wasGone`: the console was away before. Throws when it stops
 * answering.
 */
export async function readWholeMix(
  session: ConsoleSession,
  wasGone: boolean,
): Promise<ConsoleValues> {
  for (let tries = 1; ; tries++) {
    await session.driver.listen?.(wasGone || tries > 1)
    let isWhole = false
    const values = await readKeepingChanges(session, async () => {
      const read = await readStripValues(session.driver, session.address.kind)
      isWhole = read.isWhole
      return read.values
    })
    if (isWhole || tries === TRIES) return values
  }
}
