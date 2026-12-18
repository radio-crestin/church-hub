import { changeFilterQuery } from './changeFilterQuery'
import { mixingRequest } from './mixingRequest'
import { CHANGES_PAGE_SIZE } from '../constants'
import type { ChangeFilter, ChangePage } from '../types'

/** A page of the change log, newest first, within the filter; `before` a change id for older ones. */
export function fetchMixChanges(
  before?: number,
  filter?: ChangeFilter,
): Promise<ChangePage> {
  const older = before === undefined ? '' : `&before=${before}`
  return mixingRequest<ChangePage>(
    `changes?limit=${CHANGES_PAGE_SIZE}${older}${changeFilterQuery(filter)}`,
  )
}
