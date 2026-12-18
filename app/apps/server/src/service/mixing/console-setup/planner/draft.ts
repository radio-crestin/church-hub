import type { ModelLimits } from './modelLimits'
import type { SourceRule } from './sourceRules'
import type { PlanText } from '../../planText/planText'
import type {
  ChannelNow,
  ChannelPlan,
  ConsoleInput,
  ConsoleModel,
  InputRole,
  KeepExisting,
  MixerNow,
  PlanRequest,
} from '../types'

/** An input with its role settled; `roleGiven`: the role came with it, not from its name. */
export interface Input extends ConsoleInput {
  role: InputRole
  roleGiven: boolean
  rule: SourceRule
  pairOf?: Input
  side?: 'L' | 'R'
}

/** The planner's working state while it lays the console out. */
export interface Draft {
  request: PlanRequest
  model: ConsoleModel
  limits: ModelLimits
  inputs: Input[]
  warnings: PlanText[]
  manualSteps: PlanText[]
  reorder: boolean
  /** `reorder` was left out: the stage order is offered as a manual step. */
  reorderDefaulted: boolean
  /** The console before the setup; absent for a blank console. */
  now?: MixerNow
  /** Channels outside the inputs the user uses, with what they carry: never planned on. */
  occupied: Map<number, string>
  keep: Required<KeepExisting>
  /** What planProcessing found, for one warning each. */
  processing: { replaced: PlanText[]; cuts: PlanText[] }
}

/** The strip a planned channel's input comes from, as it is now. */
export const channelNow = (
  draft: Draft,
  channel: number,
): ChannelNow | undefined =>
  draft.now?.channels.find((c) => c.channel === channel)

/** The input a planned channel carries. */
export const inputOf = (draft: Draft, c: ChannelPlan): Input => {
  const input = draft.inputs.find((i) => i.channel === c.fromChannel)
  if (!input) throw new Error(`No input planned from channel ${c.fromChannel}`)
  return input
}
