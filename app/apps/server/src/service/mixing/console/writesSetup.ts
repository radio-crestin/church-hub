import { setupOfParam } from './setupOfParam'
import type { MixParam, MixTarget } from '../types'

/** Whether any of these parameters is the console's setup (setupOfParam). */
export function writesSetup(
  params: { target: MixTarget; param: MixParam }[],
): boolean {
  return params.some(
    ({ target, param }) => setupOfParam(target, param) !== null,
  )
}
