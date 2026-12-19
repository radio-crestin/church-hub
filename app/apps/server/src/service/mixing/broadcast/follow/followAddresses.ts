import { pad2 } from '@church-hub/mixer-osc'

import { FOLLOW_SIZES } from './followSizes'
import type { RoutingKind } from '../../routing/types'

/** What says whether a channel is heard on the console: its on switch, its DCAs and mute groups, and theirs. */
export function followAddresses(kind: RoutingKind): string[] {
  const size = FOLLOW_SIZES[kind]
  const count = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
  return [
    ...count(size.channels).flatMap((ch) => [
      `/ch/${pad2(ch)}/mix/on`,
      `/ch/${pad2(ch)}/grp/dca`,
      `/ch/${pad2(ch)}/grp/mute`,
    ]),
    ...count(size.dcas).map((d) => `/dca/${d}/on`),
    ...count(size.muteGroups).map((g) => `/config/mute/${g}`),
  ]
}
