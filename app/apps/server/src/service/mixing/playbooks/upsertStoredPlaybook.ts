import type { PlaybookAuthor } from './types'
import { getDatabase } from '../../../db'
import { mixingPlaybooks } from '../../../db/schema/mixing-playbooks'
import { emitMixingEvent } from '../mixingEvents'

/** Saves a user's or customized playbook (created on first save). */
export function upsertStoredPlaybook(playbook: {
  id: string
  markdown: string
  builtinBase: string | null
  author: PlaybookAuthor
}): void {
  const now = new Date()
  const values = {
    markdown: playbook.markdown,
    builtinBase: playbook.builtinBase,
    authorKind: playbook.author.kind,
    authorAgent: playbook.author.agent,
    updatedAt: now,
  }
  getDatabase()
    .insert(mixingPlaybooks)
    .values({ id: playbook.id, ...values, createdAt: now })
    .onConflictDoUpdate({ target: mixingPlaybooks.id, set: values })
    .run()
  emitMixingEvent({ type: 'playbooks' })
}
