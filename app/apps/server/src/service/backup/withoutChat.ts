import { withoutTriggers } from './cloud/resources/withoutTriggers'
import type { Database } from 'bun:sqlite'
import { createLogger } from '../../utils/logger'

const logger = createLogger('backup')

/** The chat's tables (rooms, messages, guest links, any added later) and the proposals. */
function chatTables(db: Database): string[] {
  return db
    .query<{ name: string }, []>(
      `SELECT name FROM sqlite_master WHERE type = 'table'
        AND (name LIKE 'chat\\_%' ESCAPE '\\' OR name = 'proposals')`,
    )
    .all()
    .map(({ name }) => name)
}

/**
 * Empties the chat and the proposals in a backup copy: no backup holds what
 * the worship team and the control room wrote to each other, which lives on
 * this computer only and goes after 30 days. A restore brings the chat back
 * empty, with its first room (the add-chat-rooms migration). The caller
 * compacts the copy afterwards, so no freed page keeps a message.
 */
export function removeChat(db: Database): void {
  const tables = chatTables(db)
  withoutTriggers(db, tables, () => {
    for (const table of tables) db.run(`DELETE FROM "${table}"`)
  })
  logger.info(`Backup copy made without the chat: ${tables.join(', ')}`)
}
