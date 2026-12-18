import {
  capitalized,
  channelLabel,
  nameAddress,
  userNamed,
} from './stripNames'
import type { ChannelLink } from '../../routing/channelLink'
import type { RoutingSnapshot } from '../../routing/types'

/** What a send's return channels carry now, when it is more than an unused input (a name other than the slot's, a link). */
export function occupiedReturns(
  snapshot: RoutingSnapshot,
  returns: number[],
  label: string,
  links: ChannelLink[],
): string[] {
  const channels =
    snapshot.kind === 'xair'
      ? [...new Set(returns.map((ch) => (ch === 18 ? 17 : ch)))]
      : returns
  return channels.flatMap((channel) => {
    const name = snapshot.values[nameAddress(snapshot.kind, channel)]
    const what = [
      ...(userNamed(name) && name !== label ? [`named "${name}"`] : []),
      ...links.filter((l) => l.channel === channel).map((l) => l.why),
    ]
    return what.length
      ? [
          `${capitalized(channelLabel(snapshot.kind, channel))} is in use (${what.join('; ')}): the return would replace it.`,
        ]
      : []
  })
}
