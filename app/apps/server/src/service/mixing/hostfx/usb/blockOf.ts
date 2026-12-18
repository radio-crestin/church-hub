import { CARD_ROUTING_BLOCKS } from '@church-hub/mixer-osc'

/**
 * X32/M32: the X-USB card's outputs and the input channels move in blocks of
 * 8 (`/config/routing/CARD/1-8`, `/config/routing/IN/1-8`).
 */
export type CardBlock = (typeof CARD_ROUTING_BLOCKS)[number]

/** The block a channel (or USB channel) 1-32 is in. */
export function blockOf(channel: number): CardBlock {
  return CARD_ROUTING_BLOCKS[Math.floor((channel - 1) / 8)] as CardBlock
}
