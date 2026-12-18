import { eq } from 'drizzle-orm'

import { toConsoleSetup } from './toConsoleSetup'
import { getDatabase } from '../../../../db'
import { mixingConsoleSetups as setups } from '../../../../db/schema/mixing-console-setups'
import { MixingInputError } from '../../console/mixingErrors'
import type { ConsoleSetup } from '../types'

/** A console setup by id; MixingInputError when there is none. */
export function requireConsoleSetup(setupId: string): ConsoleSetup {
  const row = getDatabase()
    .select()
    .from(setups)
    .where(eq(setups.id, setupId))
    .get()
  if (!row)
    throw new MixingInputError(
      `No console setup "${setupId}": plan one with console_setup_plan`,
    )
  return toConsoleSetup(row)
}
