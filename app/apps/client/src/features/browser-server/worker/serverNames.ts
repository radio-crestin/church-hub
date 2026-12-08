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
