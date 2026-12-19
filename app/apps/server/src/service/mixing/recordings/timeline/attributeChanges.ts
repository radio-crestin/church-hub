import { and, eq, gte, lte, ne } from 'drizzle-orm'

import type { MixerChange } from './types'
import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'
import { mixValueKey } from '../../changes/mixValueKey'
import type { ChangeSource } from '../../changes/types'
import { mixParamOfAddress } from '../../console/mixParamOfAddress'

/** A logged change this close to one the timeline saw is the same write (a drag's row carries its last move's time). */
const MATCH_MS = 10_000

const keyOf = (address: string) => {
  const { target, param } = mixParamOfAddress(address)
  return mixValueKey(target, param)
}

/**
 * Church Hub's own writes (`church-hub`) named from the change log: who (the person or the agent), which writer
 * (operator, automation, undo, ai) and why, from the logged change of the same parameter nearest in time.
 */
export function attributeChanges<T extends MixerChange>(changes: T[]): T[] {
  const own = changes.filter((c) => c.source === 'church-hub')
  if (own.length === 0) return changes
  const times = own.map((c) => Date.parse(c.at))
  const from = times.reduce((a, b) => Math.min(a, b)) - MATCH_MS
  const to = times.reduce((a, b) => Math.max(a, b)) + MATCH_MS
  const logged = getDatabase()
    .select({
      paramKey: mixingChanges.paramKey,
      source: mixingChanges.source,
      reason: mixingChanges.reason,
      userName: mixingChanges.userName,
      agentName: mixingChanges.agentName,
      createdAt: mixingChanges.createdAt,
    })
    .from(mixingChanges)
    .where(
      and(
        gte(mixingChanges.createdAt, new Date(from)),
        lte(mixingChanges.createdAt, new Date(to)),
        ne(mixingChanges.source, 'console'),
        eq(mixingChanges.status, 'applied'),
      ),
    )
    .all()
  if (logged.length === 0) return changes
  return changes.map((change) => {
    if (change.source !== 'church-hub') return change
    const key = keyOf(change.address)
    const at = Date.parse(change.at)
    let best: (typeof logged)[number] | null = null
    for (const row of logged) {
      const off = Math.abs(row.createdAt.getTime() - at)
      if (row.paramKey !== key || off > MATCH_MS) continue
      if (!best || off < Math.abs(best.createdAt.getTime() - at)) best = row
    }
    if (!best) return change
    const by = best.agentName ?? best.userName
    return {
      ...change,
      source: best.source as ChangeSource,
      ...(by && { by }),
      ...(best.reason && { reason: best.reason }),
    }
  })
}
