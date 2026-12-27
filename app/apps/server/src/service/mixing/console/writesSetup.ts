import { setupOfParam } from './setupOfParam'
import { configurationOf } from '../mixers/changes/configurationParam'
import type { MixParam, MixTarget } from '../types'

/**
 * Whether any of these is the console's setup (setupOfParam), or a mixer itself: added, set up or removed. A mixer's
 * saved configurations are the mix's: whoever may mix saves, renames and deletes them, and undoes that.
 */
export function writesSetup(
  params: { target: MixTarget; param: MixParam }[],
): boolean {
  return params.some(({ target, param }) =>
    target.kind === 'mixer'
      ? configurationOf(param) === null
      : setupOfParam(target, param) !== null,
  )
}
