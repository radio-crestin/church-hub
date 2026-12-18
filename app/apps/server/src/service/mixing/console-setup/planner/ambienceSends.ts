import { channelNow, type Draft, inputOf } from './draft'
import { busText, channelText, setupText } from './setupText'
import type { BusPlan, ChannelPlan, InputRole } from '../types'

const AMBIENCE_NAME = /\b(room|ambi(ence)?|hall|audience|crowd)\b/i
const DRUM_ROLES: InputRole[] = [
  'kick',
  'snare',
  'tom',
  'hihat',
  'overhead',
  'percussion',
]

/**
 * An ambience or audience mic in a wedge adds feedback and mud; it belongs in
 * the stream and the recording. Its monitor sends go off only when asked
 * (ambienceSends), else a warning says so. With drums on stage a room mic is
 * the drums' room, not an ambience mic.
 */
export function ambienceSends(
  draft: Draft,
  channels: ChannelPlan[],
  buses: BusPlan[],
): void {
  if (!draft.now || draft.inputs.some((i) => DRUM_ROLES.includes(i.role)))
    return
  const monitors = new Map<number, string>()
  for (const b of buses.filter((x) => x.kind === 'monitor'))
    for (const n of b.stereo ? [b.bus, b.bus + 1] : [b.bus])
      monitors.set(n, b.name)
  const label = (bus: number) => busText(bus, monitors.get(bus))
  for (const c of channels.filter((x) => !x.leaveRouting)) {
    if (c.role !== 'drum-room' && c.role !== 'other') continue
    if (!AMBIENCE_NAME.test(inputOf(draft, c).name)) continue
    const sends = (channelNow(draft, c.fromChannel)?.sends ?? []).filter(
      (s) => s.on && s.levelDb > -90 && monitors.has(s.send),
    )
    const fed = [
      ...new Set([
        ...sends.map((s) => s.send),
        ...c.monitorSends.map((s) => s.to),
      ]),
    ].sort((a, b) => a - b)
    if (fed.length === 0) continue
    if (draft.request.options?.ambienceSends === 'off') {
      c.sendsOff = fed
      c.monitorSends = []
      draft.warnings.push(
        setupText('ambienceOff', {
          channel: channelText(c.channel, c.name),
          buses: fed.map(label),
        }),
      )
    } else {
      draft.warnings.push(
        setupText('ambienceFeeds', {
          channel: channelText(c.channel, c.name),
          buses: fed.map(label),
        }),
      )
    }
  }
}
