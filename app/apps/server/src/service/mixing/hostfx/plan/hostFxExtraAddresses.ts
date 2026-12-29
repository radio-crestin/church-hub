import { pad2 } from '@church-hub/mixer-osc'

import { fxReturnTarget } from './fxReturnTarget'
import type { RoutingKind } from '../../routing/types'
import type { HostFxRequest } from '../types'

const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1)

/**
 * What the planner reads beyond the routing reader's snapshot. X32: the
 * channel names and the output sources a bus reaches the card through. X Air,
 * a send to an FX return: what says whether FX N's return is in use. WING: nothing, Host FX isn't for it.
 */
export function hostFxExtraAddresses(
  kind: RoutingKind,
  request?: Pick<HostFxRequest, 'returnTo'>,
): string[] {
  if (kind === 'xair') {
    const n = fxReturnTarget(request)
    if (n === undefined) return []
    return [
      `/fx/${n}/type`,
      `/fxsend/${n}/config/name`,
      `/rtn/${n}/mix/on`,
      `/rtn/${n}/mix/fader`,
      ...range(10).map((i) => `/rtn/${n}/mix/${pad2(i)}/level`),
      ...range(16).map((i) => `/ch/${pad2(i)}/mix/${pad2(6 + n)}/level`),
    ]
  }
  if (kind === 'wing') return []
  return [
    ...range(32).map((i) => `/ch/${pad2(i)}/config/name`),
    ...range(16).map((i) => `/outputs/p16/${pad2(i)}/src`),
    ...range(16).map((i) => `/outputs/main/${pad2(i)}/src`),
    ...range(6).map((i) => `/outputs/aux/${pad2(i)}/src`),
  ]
}
