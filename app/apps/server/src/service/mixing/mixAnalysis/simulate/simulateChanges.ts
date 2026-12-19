import { capturedStages } from './capturedStages'
import { CHANNEL_CHAIN } from './channelChain'
import { describeOp } from './describeOp'
import { gainBeforeDynamics } from './gainBeforeDynamics'
import type { ChannelRead, RenderOp } from './types'
import { unmodelledReason } from './unmodelledReason'
import type { MixParamValue } from '../../types'
import type { TapPoint } from '../types'

/** A change as the console takes it: its address, its value in Mixing's units and the console's words for it. */
export interface ResolvedChange {
  address: string
  value: MixParamValue
  description: string
}

export interface SimulationInput {
  channel: number
  /** Where on the channel the track was taken. */
  point: TapPoint
  /** The channel's values now, by address, its preamp's among them. */
  current: Map<string, MixParamValue>
  /** The channel's preamp's path (`/headamp/000/`); null when it has none. */
  headamp: string | null
  changes: ResolvedChange[]
}

export interface Simulation {
  ops: RenderOp[]
  /** Each op, named with its stage: "EQ: bell 320 Hz -6.0 dB Q 1.4". */
  applied: string[]
  notSimulated: string[]
  /** How many of the changed parameters the ops carry. */
  heard: number
}

/**
 * The ops that turn one channel's captured track into what it would be with `changes`, from the channel's values
 * now with the changes laid over them. Each stage of its processing (CHANNEL_CHAIN) the track hasn't been through
 * yet is rendered whole, as it will be set; one it has been through is rendered only when it changes, as the
 * difference (a gain's change, an EQ band taken out and the new one put in), or said in `notSimulated` when that
 * can't be done (a gate or compressor the audio already went through). The fader is always its change only.
 * Changes to anything else (another strip, a send, the routing) are said in `notSimulated` too, never dropped.
 */
export function simulateChanges(input: SimulationInput): Simulation {
  const prefix = `/ch/${String(input.channel).padStart(2, '0')}/`
  const pathOf = (address: string) =>
    address.startsWith(prefix)
      ? address.slice(prefix.length)
      : input.headamp && address.startsWith(input.headamp)
        ? `headamp/${address.slice(input.headamp.length)}`
        : null
  const addressOf = (path: string) =>
    path.startsWith('headamp/')
      ? `${input.headamp}${path.slice('headamp/'.length)}`
      : `${prefix}${path}`
  const after = new Map(input.current)
  const changed = new Set<string>()
  const notSimulated: string[] = []
  for (const change of input.changes) {
    const path = pathOf(change.address)
    if (path === null) {
      notSimulated.push(
        `${change.description}: not channel ${input.channel}'s; the simulation renders this one channel.`,
      )
    } else if (!CHANNEL_CHAIN.some((stage) => stage.owns(path))) {
      notSimulated.push(`${change.description}: ${unmodelledReason(path)}.`)
    } else if (input.current.get(change.address) === change.value) {
      notSimulated.push(
        `${change.description}: already ${String(change.value)} on the console, no change.`,
      )
    } else {
      after.set(change.address, change.value)
      changed.add(path)
    }
  }
  const before: ChannelRead = (path) => input.current.get(addressOf(path))
  const afterRead: ChannelRead = (path) => after.get(addressOf(path))
  const through = capturedStages(input.point)
  const ops: RenderOp[] = []
  const applied: string[] = []
  const heard = new Set<string>()
  CHANNEL_CHAIN.forEach((stage, i) => {
    const touched = [...changed].filter((path) => stage.owns(path))
    const ahead = i >= through
    if (!ahead && touched.length === 0) return
    const rendered = stage.render(before, afterRead, ahead)
    ops.push(...rendered.ops)
    applied.push(
      ...rendered.ops.map((op) => `${stage.name}: ${describeOp(op)}`),
    )
    notSimulated.push(...rendered.notSimulated)
    if (rendered.ops.length > 0 || rendered.notSimulated.length === 0) {
      for (const path of touched) heard.add(path)
    }
  })
  notSimulated.push(...gainBeforeDynamics(changed, through, before))
  return {
    ops,
    applied,
    notSimulated: [...new Set(notSimulated)],
    heard: heard.size,
  }
}
