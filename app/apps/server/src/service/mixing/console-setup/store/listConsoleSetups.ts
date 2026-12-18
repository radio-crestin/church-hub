import { desc, eq } from 'drizzle-orm'

import { toConsoleSetup } from './toConsoleSetup'
import { getDatabase } from '../../../../db'
import { mixingConsoleSetups as setups } from '../../../../db/schema/mixing-console-setups'
import type { ConsoleSetup } from '../types'

/** A room's console setups, newest first. */
export function listConsoleSetups(roomId: string): ConsoleSetup[] {
  return getDatabase()
    .select()
    .from(setups)
    .where(eq(setups.roomId, roomId))
    .orderBy(desc(setups.createdAt))
    .all()
    .map(toConsoleSetup)
}
