import { mixingRequest } from './mixingRequest'
import { CHANGES_PAGE_SIZE } from '../constants'
import type { ChangeLogFilter, ChangePage } from '../types'

/** A page of the change log, newest first, of the changes `filter` names; `before` a change id for older ones. */
export function fetchMixChanges(
  filter: ChangeLogFilter,
  before?: number,
): Promise<ChangePage> {
  const query = new URLSearchParams({
    limit: String(CHANGES_PAGE_SIZE),
    ...filter,
    ...(before !== undefined && { before: String(before) }),
  })
  return mixingRequest<ChangePage>(`changes?${query}`)
}
