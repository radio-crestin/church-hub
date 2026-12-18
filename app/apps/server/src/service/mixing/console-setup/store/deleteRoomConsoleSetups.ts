import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingConsoleSetups as setups } from '../../../../db/schema/mixing-console-setups'

/** Deletes every console setup planned for a room: the room is gone. */
export function deleteRoomConsoleSetups(roomId: string): void {
  getDatabase().delete(setups).where(eq(setups.roomId, roomId)).run()
}
