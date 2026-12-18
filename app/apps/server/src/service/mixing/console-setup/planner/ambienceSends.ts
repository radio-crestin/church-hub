import { channelNow, type Draft, inputOf } from './draft'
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
  const label = (bus: number) => `Bus ${bus} (${monitors.get(bus)})`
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
        `Ch ${c.channel} ${c.name} is an ambience mic: its sends to ${fed.map(label).join(', ')} go off (ambienceSends); it stays in Main LR and the recording.`,
      )
    } else {
      draft.warnings.push(
        `Ch ${c.channel} ${c.name} is an ambience mic and feeds ${fed.map(label).join(', ')}: in the wedges it adds feedback and mud. Suggested: those sends off, the mic kept to Main LR (the stream) and the recording (plan again with ambienceSends: "off").`,
      )
    }
  }
}
