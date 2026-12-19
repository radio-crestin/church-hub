import { channelText, setupText } from './setupText'
import type { PlanText } from '../../planText/planText'
import type { ChannelPlan } from '../types'

/** X32 brings channels back from the card in blocks of 8: inputs sharing a block with a Host FX return pass through the computer. */
export function hostBlockWarnings(
  channels: ChannelPlan[],
  returns: number[],
): PlanText[] {
  const blocks = [...new Set(returns.map((ch) => Math.ceil(ch / 8)))]
  return blocks.flatMap((block) => {
    const inputs = channels.filter((c) => Math.ceil(c.channel / 8) === block)
    return inputs.length
      ? [
          setupText('hostFxBlock', {
            from: block * 8 - 7,
            to: block * 8,
            channels: inputs.map((c) => channelText(c.channel, c.name)),
          }),
        ]
      : []
  })
}
