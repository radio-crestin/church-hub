import { consoleName } from './consoleName'
import type { Draft, Input } from './draft'
import type { ChannelPlan } from '../types'

interface Placed {
  input: Input
  channel: number
  linked: boolean
}

/** Drums, bass, guitars, keys, playback, vocals: the order every engineer expects on a console; a stereo pair is one unit. */
function inStageOrder(inputs: Input[]): Input[][] {
  return [...inputs]
    .sort((a, b) => a.rule.order - b.rule.order || a.channel - b.channel)
    .filter((input) => input.side !== 'R')
    .map((input) => (input.pairOf ? [input, input.pairOf] : [input]))
}

/** Re-patched into stage order, stepping over the channels the user uses for something else; [] when they don't fit. */
function reordered(draft: Draft, units: Input[][]): Placed[] {
  const taken = (ch: number) => draft.occupied.has(ch)
  const placed: Placed[] = []
  let next = 1
  for (const unit of units) {
    while (
      taken(next) ||
      (unit.length === 2 && (next % 2 === 0 || taken(next + 1)))
    )
      next++
    unit.forEach((input, i) => {
      placed.push({
        input,
        channel: next + i,
        linked: unit.length === 2 && i === 0,
      })
    })
    next += unit.length
  }
  if (next - 1 <= draft.limits.channels) return placed
  draft.warnings.push(
    `The inputs need ${next - 1} channels in stage order (stereo pairs start on odd channels): kept where they are.`,
  )
  return []
}

function keepInPlace(draft: Draft, units: Input[][]): Placed[] {
  const ordered = units.flat().map((i) => i.channel)
  if (ordered.some((ch, i) => i > 0 && ch < (ordered[i - 1] ?? 0))) {
    const names = units
      .flat()
      .map((i) => i.name)
      .join(', ')
    draft.manualSteps.push(
      `Channels kept where they are; the stage order would be: ${names}.${draft.reorderDefaulted ? ' On a console in use, re-patch by hand or plan again with reorder: true (each input then takes its sends, fader, mute and processing to its new channel).' : ''}`,
    )
  }
  return draft.inputs.map((input) => {
    const pair = input.pairOf
    const pairedHere =
      pair !== undefined &&
      input.side === 'L' &&
      input.channel % 2 === 1 &&
      pair.channel === input.channel + 1
    if (input.side === 'L' && !pairedHere)
      draft.warnings.push(
        `${input.name} and ${pair?.name} are not on an odd/even channel pair, so they can't be linked.`,
      )
    return { input, channel: input.channel, linked: pairedHere }
  })
}

function channelPlan({ input, channel, linked }: Placed): ChannelPlan {
  const { rule } = input
  return {
    channel,
    name: consoleName(input.name),
    role: input.role,
    fromChannel: input.channel,
    color: rule.color,
    icon: rule.icon,
    ...(linked && { linked }),
    pan: 0,
    toMain: input.role !== 'click',
    hpf: rule.hpf,
    eq: rule.eq,
    ...(rule.gate && { gate: rule.gate }),
    ...(rule.comp && { comp: rule.comp }),
    targetPeakDbfs: rule.targetPeakDbfs,
    dcas: [],
    muteGroups: [],
    monitorSends: [],
    fxSends: [],
    why: [rule.why],
    ...(input.performer && { performer: input.performer }),
    ...(input.micId && { micId: input.micId }),
    ...(input.sourceId && { sourceId: input.sourceId }),
  }
}

/** Where each input goes: in stage order when re-patching, else where it is (the stage order then a manual step). */
export function placeChannels(draft: Draft): ChannelPlan[] {
  const units = inStageOrder(draft.inputs)
  const moved = draft.reorder ? reordered(draft, units) : []
  const placed = moved.length > 0 ? moved : keepInPlace(draft, units)
  return placed.sort((a, b) => a.channel - b.channel).map(channelPlan)
}
