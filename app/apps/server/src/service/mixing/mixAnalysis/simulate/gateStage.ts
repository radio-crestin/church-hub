import { isKeyed } from './isKeyed'
import { nothing } from './nothing'
import { readNumber } from './readNumber'
import { readSwitch } from './readSwitch'
import type { ChainStage, ChannelRead, Rendered } from './types'

/** The gate as `read` sets it: GATE as it is, an expander (EXP2-4) as a gate; ducking or another key is left out. */
function gateRendered(read: ChannelRead): Rendered {
  if (!readSwitch(read, 'gate/on')) return nothing()
  const mode = String(read('gate/mode') ?? 'GATE')
  if (mode === 'DUCK' || isKeyed(read, 'gate')) {
    return {
      ops: [],
      notSimulated: [
        'Gate: it ducks or listens to another channel (its key), which one track does not carry; left out.',
      ],
    }
  }
  return {
    ops: [
      {
        kind: 'gate',
        thresholdDb: readNumber(read, 'gate/thr', -80),
        rangeDb: readNumber(read, 'gate/range', 60),
        attackMs: readNumber(read, 'gate/attack'),
        holdMs: readNumber(read, 'gate/hold'),
        releaseMs: readNumber(read, 'gate/release', 100),
      },
    ],
    notSimulated:
      mode === 'GATE'
        ? []
        : [`Gate mode ${mode} (an expander): rendered as a gate.`],
  }
}

/** The gate: a change to one the capture already went through can't be taken back out of it. */
export const gateStage: ChainStage = {
  name: 'Gate',
  owns: (path) => path.startsWith('gate/') && !path.startsWith('gate/filter'),
  render: (_before, after, ahead) =>
    ahead
      ? gateRendered(after)
      : {
          ops: [],
          notSimulated: [
            'Gate change: the capture is already past the gate, so its work can not be undone (capture the channel at its input).',
          ],
        },
}
