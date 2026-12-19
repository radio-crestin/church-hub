import { CARD_ROUTING_BLOCKS } from '@church-hub/mixer-osc'

/** The X32 routing block of 8 a channel (or card output) sits in: 13 → "9-16". */
export function blockOf(channel: number): (typeof CARD_ROUTING_BLOCKS)[number] {
  const block = CARD_ROUTING_BLOCKS[Math.floor((channel - 1) / 8)]
  if (!block) throw new Error(`No X32 routing block holds ${channel}`)
  return block
}
