import type { Database } from 'bun:sqlite'

/** The agent that made a mixing change over MCP (`mixing_changes.agent_name`). Idempotent. */
export function addMixingChangeAgent(db: Database): void {
  const columns = db
    .query<{ name: string }, []>('PRAGMA table_info(mixing_changes)')
    .all()
  if (columns.some((column) => column.name === 'agent_name')) return
  db.run('ALTER TABLE mixing_changes ADD COLUMN agent_name TEXT')
}
