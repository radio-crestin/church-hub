import type { StartMessage } from './protocol'

/**
 * The names a database's server goes by in this browser, shared by its
 * tabs and its worker: each church's database (and the guest's) has its
 * own OPFS pool, its own lock and its own channel, so tabs of different
 * churches never stand in each other's way.
 */

/** The database a start opens: a church's, or the guest's. */
export const databaseKey = (start: StartMessage) =>
  start.mode === 'church' ? churchKey(start.church.churchId) : start.mode

export const churchKey = (churchId: string) => `church-${churchId}`

/** A church's database file, in its pool. */
export const churchDatabaseFile = (churchId: string) => `/church-${churchId}.db`

/** The OPFS pool the database lives in. */
export const poolName = (key: string) => `church-hub-${key}`

/** The Web Lock its server's tab holds: one tab runs it, the others use it. */
export const serverLockName = (key: string) => `church-hub-server:${key}`

/** The BroadcastChannel its tabs and its server's worker talk over. */
export const tabsChannelName = (key: string) => `church-hub-tabs:${key}`

/** Held by each tab for its life: the server ends its session once it goes. */
export const tabLockName = (tab: string) => `church-hub-tab:${tab}`

/** Held by the server's worker for its life: its tabs learn it went. */
export const leaderLockName = (leader: string) => `church-hub-leader:${leader}`

/**
 * Held for its life, alone, by a tab of an older version running the one
 * shared pool of before. Every server tab of this version holds it shared,
 * so such a tab, opened now, is refused (its own notice) and never runs a
 * second sync as the same device.
 */
export const LEGACY_LOCK = 'church-hub-browser-server'

/** Held while a tab moves a database out of the old shared pool, or deletes one there. */
export const LEGACY_POOL_LOCK = 'church-hub-legacy-pool'

/** How long a tab waits for those locks before it gives up (DatabaseHeldError). */
export const LEGACY_WAIT_MS = 10_000
