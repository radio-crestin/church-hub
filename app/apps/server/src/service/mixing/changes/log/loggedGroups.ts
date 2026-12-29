import { AsyncLocalStorage } from 'node:async_hooks'

import type { ChangeSource } from '../types'

interface Collector {
  groups: Set<string>
  /** Answered: what goes on after it (a mixer it connected) is no longer its own. */
  isDone: boolean
}

const asked = new AsyncLocalStorage<Collector>()

/** Runs a request's work, and returns the change groups it logged beside its answer. */
export async function withLoggedGroups<T>(
  work: () => Promise<T>,
): Promise<{ answer: T; groups: string[] }> {
  const collector: Collector = { groups: new Set(), isDone: false }
  try {
    const answer = await asked.run(collector, work)
    return { answer, groups: [...collector.groups] }
  } finally {
    collector.isDone = true
  }
}

/** Counts a logged change as made by the request running now; one made on the console, or by an automation, never is. */
export function noteLoggedGroup(groupId: string, source: ChangeSource): void {
  const collector = asked.getStore()
  if (!collector || collector.isDone) return
  if (source === 'console' || source === 'automation') return
  collector.groups.add(groupId)
}
