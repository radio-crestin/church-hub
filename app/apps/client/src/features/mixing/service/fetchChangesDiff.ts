import { changeFilterQuery } from './changeFilterQuery'
import { mixingRequest } from './mixingRequest'
import type { ChangeFilter, MixDiffEntry } from '../types'

/** What the changes within the filter did in the end, per parameter (two moments, or one and now). */
export function fetchChangesDiff(
  filter: ChangeFilter,
): Promise<MixDiffEntry[]> {
  return mixingRequest<MixDiffEntry[]>(
    `changes/diff?${changeFilterQuery(filter).slice(1)}`,
  )
}
