import { setupOfParam } from './setupOfParam'
import type { MixParam, MixTarget } from '../types'

/** Whether any of these is the console's setup (setupOfParam), or a mixer itself: added, set up or removed. */
export function writesSetup(
  params: { target: MixTarget; param: MixParam }[],
): boolean {
  return params.some(
    ({ target, param }) =>
      target.kind === 'mixer' || setupOfParam(target, param) !== null,
  )
}
