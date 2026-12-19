import { channelNow, type Draft } from './draft'
import { busText, setupText } from './setupText'
import type { ChannelPlan } from '../types'

/** Taps before the fader: X Air IN, PREEQ, POSTEQ, PRE; X32 IN/LC, <-EQ, EQ->, PRE. */
const PRE_FADER = new Set([
  'IN',
  'PREEQ',
  'POSTEQ',
  'PRE',
  'IN/LC',
  '<-EQ',
  'EQ->',
])

/**
 * With the PA on buses, the channels' sends to them are the house mix and
 * stay as they are; sent before the fader, the channel faders only move the
 * main mix, not what the room hears. Switched to post-fader (levels kept)
 * only when asked (houseTap), else a warning and a manual step say so.
 */
export function houseSends(draft: Draft, channels: ChannelPlan[]): void {
  const house = draft.request.houseBuses ?? []
  if (!draft.now || house.length === 0) return
  const pre = channels
    .filter((c) => !c.leaveRouting)
    .map((c) => ({
      c,
      buses: (channelNow(draft, c.fromChannel)?.sends ?? [])
        .filter(
          (s) =>
            s.on &&
            s.levelDb > -90 &&
            house.includes(s.send) &&
            PRE_FADER.has(s.tap),
        )
        .map((s) => s.send),
    }))
    .filter((x) => x.buses.length)
  if (pre.length === 0) return
  const fed = [...new Set(pre.flatMap((x) => x.buses))].sort((a, b) => a - b)
  const name = (bus: number) =>
    draft.now?.buses.find((b) => b.bus === bus)?.name
  const buses = fed.map((bus) => busText(bus, name(bus)))
  if (draft.request.options?.houseTap === 'POST') {
    for (const x of pre) x.c.postSends = x.buses
    draft.warnings.push(setupText('houseTapPost', { buses, count: pre.length }))
    return
  }
  draft.warnings.push(setupText('housePreFader', { buses, count: pre.length }))
  draft.manualSteps.push(setupText('houseTapStep', { buses }))
}
