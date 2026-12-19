import type { ConsoleHolder } from './consoleHolders'
import type { HeldChannel } from '../types'

const NAME = /^\/ch\/(\d\d)\/config\/name$/

/** The channels a holder named: where a Host FX slot plays its effect back. Not inputs: the setup plans nothing on them. */
export function heldReturns(holders: ConsoleHolder[]): HeldChannel[] {
  return holders
    .flatMap(({ holder, restore }) =>
      restore.flatMap(({ address }) => {
        const channel = NAME.exec(address)?.[1]
        return channel ? [{ channel: Number(channel), holder }] : []
      }),
    )
    .sort((a, b) => a.channel - b.channel)
}
