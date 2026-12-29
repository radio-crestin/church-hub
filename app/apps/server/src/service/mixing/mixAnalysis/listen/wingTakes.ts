import type { ListenWant } from './types'
import type { RoutingSnapshot } from '../../routing/types'
import {
  type WingSource,
  wingChannelSources,
  wingSourceAt,
} from '../../routing/wing/wingSource'
import type { WingStripTap } from '../../routing/wing/wingUserSignals'
import type { TapPoint } from '../types'

/** One way a WING can give a sound: a source any send can carry, or a strip's own sound at a tap. */
export type WingTake = { point: TapPoint } & (
  | { source: WingSource }
  | { strip: WingStripTap }
)

/** The ways a WING can give a want, best first: a mix as it leaves, a channel at the taps it may be taken at. */
export function wingTakes(
  values: RoutingSnapshot['values'],
  want: ListenWant,
): WingTake[] {
  const { channel, group, output, source } = want
  if (output !== undefined) {
    const fed = wingSourceAt(values, {
      group: `${output}/grp`,
      input: `${output}/in`,
    })
    return fed ? [{ point: 'mix', source: fed }] : []
  }
  if (channel === undefined) {
    return group ? [{ point: 'mix', source: { group, input: source } }] : []
  }
  return want.taps.flatMap((tap): WingTake[] => {
    if (tap === 'PRE' || tap === 'POST') {
      return [
        {
          point: tap === 'PRE' ? 'pre-fader' : 'post-fader',
          strip: { kind: 'CH', number: channel, tap },
        },
      ]
    }
    const [input] = wingChannelSources(values, channel)
    return input ? [{ point: 'socket', source: input }] : []
  })
}
