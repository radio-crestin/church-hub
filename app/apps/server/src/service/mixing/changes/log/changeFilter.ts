import {
  and,
  eq,
  gte,
  inArray,
  like,
  lt,
  lte,
  ne,
  or,
  type SQL,
} from 'drizzle-orm'

import { mixingChanges } from '../../../../db/schema'
import type { ChangeSource } from '../types'

/** Which changes: by who made them (source, agent), which strips, when, or which group. */
export interface ChangeFilter {
  sources?: ChangeSource[]
  /** Strips by their key (`channel:3`, `bus:1`, `main`): their own parameters and, for a channel, its sends. */
  targets?: string[]
  /** Unix ms, inclusive. */
  since?: number
  /** Unix ms, inclusive. */
  until?: number
  groupId?: string
  ids?: number[]
  /** The agents that made them over MCP, by name ("Claude Code"): an agent's session. */
  agents?: string[]
  /** The mixers they went to, by id: a saved console's id, `virtual`. */
  mixers?: string[]
  /** The Church Hub sessions (terminal tabs) the agents made them in. */
  sessions?: string[]
}

/** A strip's changes (or a kind's, `channel`): its own parameters, and a channel's sends (`send:3:*`). */
function targetCondition(key: string): SQL | undefined {
  const channel = /^channel(?::(\d+))?$/.exec(key)
  return or(
    like(mixingChanges.paramKey, `${key}:%`),
    channel
      ? like(mixingChanges.paramKey, `send:${channel[1] ?? '%'}:%`)
      : undefined,
  )
}

/** The filter as a WHERE condition; never what a listen set and put back (passingChanges). */
export function changeCondition(filter: ChangeFilter): SQL | undefined {
  const where: (SQL | undefined)[] = [ne(mixingChanges.status, 'put_back')]
  if (filter.sources?.length) {
    where.push(inArray(mixingChanges.source, filter.sources))
  }
  if (filter.targets?.length)
    where.push(or(...filter.targets.map(targetCondition)))
  if (filter.since !== undefined) {
    where.push(gte(mixingChanges.createdAt, new Date(filter.since)))
  }
  if (filter.until !== undefined) {
    where.push(lte(mixingChanges.createdAt, new Date(filter.until)))
  }
  if (filter.groupId) where.push(eq(mixingChanges.groupId, filter.groupId))
  if (filter.ids) where.push(inArray(mixingChanges.id, filter.ids))
  if (filter.agents?.length) {
    where.push(inArray(mixingChanges.agentName, filter.agents))
  }
  if (filter.mixers?.length) {
    where.push(inArray(mixingChanges.mixerId, filter.mixers))
  }
  if (filter.sessions?.length) {
    where.push(inArray(mixingChanges.sessionId, filter.sessions))
  }
  return and(...where)
}

/** Older than the change id `before` (paging), within the filter. */
export function pageCondition(filter: ChangeFilter, before?: number) {
  return and(
    changeCondition(filter),
    before === undefined ? undefined : lt(mixingChanges.id, before),
  )
}
