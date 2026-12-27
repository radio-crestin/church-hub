import { pad2, soloSwitchAddress, soloSwitches } from '@church-hub/mixer-osc'

import type { Parts, PracticeMix } from './practiceInputs'
import { strengthOf } from './strengthOf'
import { soloModelOf } from '../../listen/soloModelOf'
import type { RoutingSnapshot } from '../../routing/types'
import { dcaList } from '../../soloLoop/dcaList'

type Kind = RoutingSnapshot['kind']

const channelsOf = (kind: Kind) =>
  Array.from({ length: kind === 'x32' ? 32 : 16 }, (_, i) => i + 1)

/** What the practice card needs to play the solo bus: every solo switch, PFL or AFL, the mute, and the DCA groups. */
export const soloAddresses = (kind: Kind): string[] => [
  ...soloSwitches(soloModelOf(kind)).map((s) => soloSwitchAddress(s.sw)),
  '/config/solo/chmode',
  '/config/solo/mute',
  ...channelsOf(kind).map((n) => `/ch/${pad2(n)}/grp/dca`),
]

/** The solo bus of the practice console: the soloed channels, buses, DCAs or main; the main with nothing soloed. */
export function practiceSolo(
  kind: Kind,
  values: Record<string, unknown>,
  mix: PracticeMix,
): (side: 'L' | 'R') => Parts {
  if (strengthOf.on(values['/config/solo/mute'])) return () => ({})
  const soloed = soloSwitches(soloModelOf(kind)).filter((s) =>
    strengthOf.on(values[soloSwitchAddress(s.sw)]),
  )
  if (soloed.length === 0) return mix.main
  const channel = (n: number) =>
    mix.channel(n, n - 1, values['/config/solo/chmode'] === 'AFL')
  return (side) =>
    soloed
      .map(({ strip: { kind: strip, number = 0 } }): Parts => {
        if (strip === 'channel') return channel(number)
        if (strip === 'bus') return mix.bus(number)
        if (strip === 'main') return mix.main(side)
        if (strip === 'dca')
          return channelsOf(kind)
            .filter((n) =>
              dcaList(values[`/ch/${pad2(n)}/grp/dca`]).includes(number),
            )
            .map(channel)
            .reduce(sum, {})
        return {}
      })
      .reduce(sum, {})
}

const sum = (a: Parts, b: Parts): Parts =>
  Object.entries(b).reduce(
    (parts, [part, gain]) => ({
      ...parts,
      [part]: (parts[Number(part)] ?? 0) + gain,
    }),
    a,
  )
