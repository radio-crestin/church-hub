import { eq } from 'drizzle-orm'

import type { StoredPlaybook } from './types'
import { getDatabase } from '../../../db'
import { mixingPlaybooks } from '../../../db/schema/mixing-playbooks'

type Row = typeof mixingPlaybooks.$inferSelect

function toStored(row: Row): StoredPlaybook {
  return {
    id: row.id,
    markdown: row.markdown,
    builtinBase: row.builtinBase,
    author: {
      kind: row.authorKind === 'agent' ? 'agent' : 'user',
      agent: row.authorAgent,
    },
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  }
}

/** Every user's and customized playbook. */
export function readStoredPlaybooks(): StoredPlaybook[] {
  return getDatabase().select().from(mixingPlaybooks).all().map(toStored)
}

export function readStoredPlaybook(id: string): StoredPlaybook | null {
  const row = getDatabase()
    .select()
    .from(mixingPlaybooks)
    .where(eq(mixingPlaybooks.id, id))
    .get()
  return row ? toStored(row) : null
}
