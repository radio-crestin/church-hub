import type { ConsoleHolder } from './consoleHolders'
import { heldAddresses } from './heldAddresses'
import { heldChannels } from './heldChannels'
import { heldReturns } from './heldReturns'
import { englishText } from '../../planText/englishText'
import type { MixerNow } from '../types'

/**
 * The console as it is, with what the holders keep on it: the input
 * channels they hold (no re-patch moves an input off or onto them) and the
 * ones a slot plays its effect back on, taken like any channel in use for
 * something else (never planned on; a re-patch steps over them).
 */
export function withHolders(now: MixerNow, holders: ConsoleHolder[]): MixerNow {
  const returns = heldReturns(holders)
  const isReturn = (channel: number) =>
    returns.some((r) => r.channel === channel)
  return {
    ...now,
    occupied: [
      ...now.occupied.filter((o) => !isReturn(o.channel)),
      ...returns.map(({ channel, holder }) => ({
        channel,
        why: `${englishText(holder)} plays back here`,
      })),
    ].sort((a, b) => a.channel - b.channel),
    held: heldChannels(heldAddresses(holders)).filter(
      (h) => !isReturn(h.channel),
    ),
  }
}
