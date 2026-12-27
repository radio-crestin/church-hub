import { readRuns } from './readRuns'
import { getAppliedGroup } from '../../mixing/changes/log/getAppliedGroup'
import type { Access } from '../access'
import { maySee } from '../list/mayUse'
import { providerOf } from '../providers'
import { AUTOMATION_TYPES, type AutomationRun } from '../types'

/** A run as the history shows it: whether all it changed was taken back since. */
export interface ListedRun extends AutomationRun {
  undone: boolean
}

export interface RunsPage {
  runs: ListedRun[]
  /** Where the next page starts (`before`); null at the oldest run. */
  next: number | null
}

/** With what the mixer's change log says of it now; once that let its changes go, there is nothing left to undo. */
function withUndone(run: AutomationRun): ListedRun {
  const changes = run.changeGroup ? getAppliedGroup(run.changeGroup) : []
  if (changes.length === 0) return { ...run, changeGroup: null, undone: false }
  return { ...run, undone: changes.every(({ undoneBy }) => undoneBy !== null) }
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
    runs: read.filter(seen).map(withUndone),
    next: read.length === limit ? (read.at(-1)?.id ?? null) : null,
  }
}
