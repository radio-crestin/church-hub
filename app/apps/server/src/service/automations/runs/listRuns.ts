import { readRuns } from './readRuns'
import type { Access } from '../access'
import { maySee } from '../list/mayUse'
import { providerOf } from '../providers'
import { AUTOMATION_TYPES, type AutomationRun } from '../types'

export interface RunsPage {
  runs: AutomationRun[]
  /** Where the next page starts (`before`); null at the oldest run. */
  next: number | null
}

/**
 * What the automations did, the newest first, of those this person may see:
 * a page of at most `limit`, before the run `before` when given.
 */
export function listRuns(
  access: Access,
  limit: number,
  before?: number,
): RunsPage {
  const read = readRuns([...AUTOMATION_TYPES], limit, before)
  const seen = ({ automations }: AutomationRun) =>
    automations.every((key) => {
      const provider = providerOf(key)
      return provider !== null && maySee(provider, access)
    })
  return {
    runs: read.filter(seen),
    next: read.length === limit ? (read.at(-1)?.id ?? null) : null,
  }
}
