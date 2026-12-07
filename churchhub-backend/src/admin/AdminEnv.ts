import type { Context } from 'hono'
import type { Bindings } from '../types'
import type { AdminSession } from './adminSession'
import type { AuditEntry } from './auditLog'

/** The admin panel's Hono env: the signed-in admin and what its call changed. */
export type AdminEnv = {
  Bindings: Bindings
  Variables: { admin: AdminSession; audit: Partial<AuditEntry> }
}
export type AdminContext = Context<AdminEnv>
