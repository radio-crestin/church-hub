import type { PlanText } from '../../planText/planText'
import type { HeldChannel } from '../types'

/** The channel strips the held addresses are on (`/ch/05/…`), each with who holds it. */
export function heldChannels(held: Map<string, PlanText>): HeldChannel[] {
  const channels = new Map<number, PlanText>()
  for (const [address, holder] of held) {
    const channel = /^\/ch\/(\d\d)\//.exec(address)?.[1]
    if (channel && !channels.has(Number(channel)))
      channels.set(Number(channel), holder)
  }
  return [...channels.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([channel, holder]) => ({ channel, holder }))
}
