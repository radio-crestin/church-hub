import type { RoutingChange } from './types'
import { wingChannelOf } from './wing/wingRoutingAddresses'
import { channelsText } from '../planText/channelsText'
import { type PlanText, text } from '../planText/planText'
import { activeSoloLoop } from '../soloLoop/activeSoloLoop'
import { soloLoopChannels } from '../soloLoop/soloLoopChannels'

/**
 * Loop channels a playback would switch to their USB return (X Air rtnsw ON, an X32 input block re-patched to the
 * card): the solo loop's guard refuses those writes, so the plan says why first instead of "the console did not
 * take it". Empty without a loop.
 */
export function soloLoopRefusals(changes: RoutingChange[]): {
  channels: number[]
  texts: PlanText[]
} {
  const loop = soloLoopChannels(activeSoloLoop())
  if (loop.length === 0) return { channels: [], texts: [] }
  const held = new Set<number>()
  for (const { address, value } of changes) {
    const rtn = /^\/ch\/(\d\d)\/preamp\/rtnsw$/.exec(address)
    if (rtn && String(value) === 'ON' && loop.includes(Number(rtn[1]))) {
      held.add(Number(rtn[1]))
    }
    const source = wingChannelOf(address)
    if (source !== null && loop.includes(source)) held.add(source)
    const block = /^\/config\/routing\/(?:IN|PLAY)\/(\d+)-(\d+)$/.exec(address)
    if (block) {
      for (const ch of loop) {
        if (ch >= Number(block[1]) && ch <= Number(block[2])) held.add(ch)
      }
    }
  }
  const channels = [...held].sort((a, b) => a - b)
  return {
    channels,
    texts: channels.length
      ? [text('conflict.soloLoopChannel', { channels: channelsText(channels) })]
      : [],
  }
}
