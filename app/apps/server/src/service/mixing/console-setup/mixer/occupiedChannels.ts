import type { SceneRead } from './sceneReader'
import { channelStrip } from '../planner/stripPaths'
import type { ChannelLink, ChannelNow, ConsoleModel, MixerNow } from '../types'

/** The socket a channel takes: X Air insrc (1-16 In, 17-18 aux in), X32 its source. */
export function channelSocket(
  read: SceneRead,
  model: ConsoleModel,
  channel: number,
): number | undefined {
  const value = read(
    `/${channelStrip(channel)}/config/${model === 'xair' ? 'insrc' : 'source'}`,
  )
  if (model === 'x32')
    return typeof value === 'number' && value > 0 ? value : undefined
  if (typeof value !== 'string') return undefined
  const n = /^In(\d\d)$/.exec(value)?.[1]
  return n ? Number(n) : value === 'L' ? 17 : value === 'R' ? 18 : undefined
}

/** What each channel carries when it is not a plain input: a name, a stage link, a USB return, the input of a linked channel. */
export function occupiedChannels(
  read: SceneRead,
  model: ConsoleModel,
  channels: ChannelNow[],
  links: ChannelLink[],
): MixerNow['occupied'] {
  const occupied = new Map<number, string>()
  const add = (channel: number, why: string) => {
    const known = occupied.get(channel)
    occupied.set(channel, known ? `${known}; ${why}` : why)
  }
  for (const c of channels) {
    if (c.name) add(c.channel, `named "${c.name}"`)
    if (c.usbReturn) add(c.channel, 'plays its USB return')
  }
  for (const link of links)
    if (link.channel >= 1 && link.channel <= channels.length)
      add(link.channel, link.why)
  // A linked input reaches every channel patched to its socket (on X Air any channel takes any socket).
  for (const link of links) {
    const input = channelSocket(read, model, link.channel)
    if (input === undefined) continue
    for (const c of channels) {
      if (
        c.channel !== link.channel &&
        channelSocket(read, model, c.channel) === input
      )
        add(c.channel, `takes the input of ch ${link.channel} (${link.why})`)
    }
  }
  return [...occupied.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([channel, why]) => ({ channel, why }))
}
