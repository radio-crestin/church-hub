import type { PlanText } from '../types'

/** The console setup as console_setup_get returns it (only what the review shows). */
export type SetupStatus =
  | 'proposed'
  | 'awaiting-approval'
  | 'applied'
  | 'undone'
  | 'superseded'

export interface DiffEntry {
  address: string
  strip: string
  category: string
  categoryLabel: string
  fieldLabel: string
  unit?: string
  oldDisplay: string
  newDisplay: string
}

export interface DiffGroup {
  strip: string
  stripLabel: string
  stripName?: string
  categories: Array<{
    category: string
    categoryLabel: string
    entries: DiffEntry[]
  }>
  count: number
}

export interface ChannelPlan {
  channel: number
  name: string
  role: string
  fromChannel: number
  performer?: string
  linked?: boolean
  toMain: boolean
  hpf: { on: boolean; hz: number }
  gate?: { mode: string; thrDb: number }
  comp?: { ratio: string; thrDb: number }
  subgroup?: number
  kept?: string[]
  dcas: number[]
}

export interface BusPlan {
  bus: number
  name: string
  kind: 'monitor' | 'subgroup' | 'fx-send'
  stereo: boolean
  tap: string
  performer?: string
  monitor?: 'wedge' | 'iem' | 'none'
  existing?: boolean
  keepSends?: boolean
}

export interface FxPlan {
  slot: number
  type: string
  name: string
  use: 'send' | 'insert' | 'kept' | 'spare'
  fedBy?: string
  insertedOn?: string[]
}

export interface GroupPlan {
  number: number
  name: string
  members: string[]
}

export interface ConsolePlan {
  model: 'x32' | 'xair'
  channels: ChannelPlan[]
  freedChannels: number[]
  buses: BusPlan[]
  dcas: GroupPlan[]
  muteGroups: GroupPlan[]
  fx: FxPlan[]
  warnings: PlanText[]
  manualSteps: PlanText[]
}

export interface ConsoleSetup {
  id: string
  status: SetupStatus
  consoleKind: string
  plan: ConsolePlan
  diff: { groups: DiffGroup[]; count: number }
  /** Why each high-risk strip needs a look, by strip ("ch/03"). */
  risks: Record<string, string[]>
  skipped: string[]
  written: number | null
  createdBy: string
  requestedBy: string | null
  createdAt: number
  appliedAt: number | null
  undoneAt: number | null
}

export interface PlanChoices {
  reorder: boolean
  subgroups: boolean
  processing: 'keep' | 'fill-empty' | 'replace'
  tempoBpm: number | null
}
