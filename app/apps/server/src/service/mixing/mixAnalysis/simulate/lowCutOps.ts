import { readNumber } from './readNumber'
import { readSwitch } from './readSwitch'
import type { ChannelRead, RenderOp } from './types'

/** A fourth-order Butterworth high-pass as two second-order sections. */
const FOURTH_ORDER_Q = [0.541, 1.307]

/** The channel's low cut (preamp high-pass): 12 dB/oct one section; 18 and 24 dB/oct rendered as 24. */
export function lowCutOps(read: ChannelRead): RenderOp[] {
  if (!readSwitch(read, 'preamp/hpon')) return []
  const hz = readNumber(read, 'preamp/hpf', 80)
  const slope = readNumber(read, 'preamp/hpslope', 12)
  return slope > 12
    ? FOURTH_ORDER_Q.map((q): RenderOp => ({ kind: 'highpass', hz, q }))
    : [{ kind: 'highpass', hz }]
}
