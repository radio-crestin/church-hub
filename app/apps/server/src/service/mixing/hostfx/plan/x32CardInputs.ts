import type { PlanBuilder } from './PlanBuilder'
import { blockChannels } from '../../routing/blockChannels'
import { blockOf } from '../../routing/blockOf'
import { compactList } from '../../routing/compactList'
import { x32InputSet } from '../../routing/x32InputSet'
import type { SlotClaim } from '../types'

/**
 * Puts the input blocks of `channels` on the card. The card block carries
 * the same inputs to the computer, so the engine can copy the block's other
 * channels through. Returns those other channels (the passthrough).
 */
export function x32CardInputs(
  plan: PlanBuilder,
  channels: number[],
  others: SlotClaim[],
): number[] {
  const set = x32InputSet(plan.snapshot)
  const blocks = [...new Set(channels.map(blockOf))]
  for (const block of blocks) {
    const inAddress = `/config/routing/${set}/${block}`
    const cardAddress = `/config/routing/CARD/${block}`
    const feeding = String(plan.value(inAddress) ?? `AN${block}`)
    let original = feeding
    if (feeding.startsWith('CARD')) {
      const claimed = others.find((s) => cardAddress in s.requires)?.requires[
        cardAddress
      ]
      const onCard = String(plan.value(cardAddress) ?? '')
      original = String(
        claimed ?? (/^(AN|A|B)\d/.test(onCard) ? onCard : `AN${block}`),
      )
      if (!others.some((s) => inAddress in s.requires)) {
        plan.warnings.push(
          `Channels ${block} already play the USB card (a playback, or a DAW?): the slot keeps them on it and the card carries ${original}.`,
        )
      }
    }
    plan.want(
      cardAddress,
      original,
      `Card ${block} carries ${original} to the computer (for the effect and the passthrough)`,
    )
    plan.want(inAddress, `CARD${block}`, `Channels ${block} play card ${block}`)
  }
  if (set === 'PLAY') {
    plan.notes.push(
      'The console uses its PLAY input routing (routswitch), so that set is changed.',
    )
  }
  const passthrough = blocks
    .flatMap(blockChannels)
    .filter((c) => !channels.includes(c))
  plan.notes.push(
    `The X32 moves inputs in blocks of 8: channels ${compactList(passthrough)} also come back through the card. ` +
      'The engine copies them through unchanged (passthrough), which adds its latency to them; a recording still gets them raw.',
  )
  return passthrough
}
