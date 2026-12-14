import { mixingRequest } from './mixingRequest'
import { CHANGES_PAGE_SIZE } from '../constants'
import type { ChangePage } from '../types'

/** A page of the change log, newest first; `before` a change id for older ones. */
export function fetchMixChanges(before?: number): Promise<ChangePage> {
  const older = before === undefined ? '' : `&before=${before}`
  return mixingRequest<ChangePage>(`changes?limit=${CHANGES_PAGE_SIZE}${older}`)
}
