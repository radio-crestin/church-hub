// The console setup: what the planner is given (the stage's inputs, the
// performers, the console as it is now), what it proposes (the plan), and the
// record kept of each proposal (Mixing › Settings › Console setup).
// Ported from AI Mixing's console setup. Left out on purpose: the room's
// speakers and geometry (Church Hub's rooms have none yet, so no house mixes on
// buses, no fill matrices from speakers, no stage pans from positions),
// preamp gains from recordings, capture setups and the solo loop. Host FX
// slots and monitors on USB are planned around: what they hold is never
// written, and their channels keep their inputs (held/).
import type { DiffGroup } from '@church-hub/mixer-osc'

import type { PerformerRole } from '../performers'
import type { PlanText } from '../planText/planText'

export type { DiffGroup }

/** The console family the planner lays out (the practice mixer is an X32). */
export type ConsoleModel = 'x32' | 'xair'

/** What an input carries: it decides its place, colour, processing, DCA, subgroup and FX sends. */
export type InputRole =
  | 'kick'
  | 'snare'
  | 'tom'
  | 'hihat'
  | 'overhead'
  | 'drum-room'
  | 'percussion'
  | 'bass'
  | 'electric-guitar'
  | 'acoustic-guitar'
  | 'keys'
  | 'piano'
  | 'playback'
  | 'click'
  | 'lead-vocal'
  | 'backing-vocal'
  | 'speech'
  | 'other'

export interface ConsoleInput {
  name: string
  /** Guessed from the name (and the stage source's kind) when left out. */
  role?: InputRole
  /** The channel it arrives on now. */
  channel: number
  /** Who plays or sings it: their monitor mix hears more of it. */
  performer?: string
  /** Where it stands, audience view: -100 left … +100 right. */
  stagePan?: number
  /** The stage mic or source it comes from, so the stage's links follow a moved channel. */
  micId?: string
  sourceId?: string
}

export type MonitorKind = 'wedge' | 'iem' | 'none'

/** Someone the setup makes a monitor mix for (or a mix several people share). */
export interface SetupPerformer {
  name: string
  role?: PerformerRole
  monitor: MonitorKind
  /** A bus already wired to their wedge or in-ear transmitter: kept there. */
  bus?: number
  /** With `bus`: keep the sends to it as they are (default true); false makes a new mix there. */
  keepSends?: boolean
  /** Others who share this mix: their channels get the "own" level too. */
  hears?: string[]
}

/**
 * keep: an already processed channel keeps its HPF, EQ and dynamics;
 * fill-empty: each of HPF, EQ, gate and compressor that is off gets the
 * starting point, the others stay; replace: the starting points everywhere
 * (narrow cuts still stay on their band).
 */
export type ProcessingMode = 'keep' | 'replace' | 'fill-empty'

/** What the setup keeps as the user left it: named DCAs, FX slots in use, named buses. */
export interface KeepExisting {
  dcas?: boolean
  fx?: boolean
  buses?: boolean
}

export interface PlanOptions {
  /** Put the inputs in stage order by re-patching channel sources. Default true on an X32 with no kept monitor mix, false on X Air. */
  reorder?: boolean
  /** X32: drum / vocal / BGV / instrument subgroups where buses are left (default true). */
  subgroups?: boolean
  /** Tempo for the vocal delay (a quarter note); 375 ms when not given. */
  tempoBpm?: number
  /** X32 matrix outputs for fills or a recorder. */
  matrices?: Array<{ name: string; kind: 'fill' | 'record' }>
  processing?: ProcessingMode
  /** Default true for each: what the user named or set up stays. */
  keepExisting?: boolean | KeepExisting
  /** An ambience / audience mic's sends to the monitor buses go off. */
  ambienceSends?: 'off'
}

// ---------- the console as it is now ----------

export interface EqBandNow {
  band: number
  type: string
  hz: number
  gainDb: number
  q: number
}

/** A send on a strip: X Air buses 1-6 then FX sends 7-10; X32 buses 1-16. `tap`: X Air the send's, X32 its pair's type. */
export interface SendNow {
  send: number
  levelDb: number
  on: boolean
  tap: string
}

/** A channel strip as it is before the setup. */
export interface ChannelNow {
  channel: number
  name: string
  hpf: { on: boolean; hz: number }
  eq: { on: boolean; bands: EqBandNow[] }
  gateOn: boolean
  compOn: boolean
  /** DCA group memberships (bit n-1 = group n). */
  dcaMask: number
  /** Plays a USB return instead of its input (X Air rtnsw, X32 an input block on the card). */
  usbReturn: boolean
  sends: SendNow[]
  /** The strip's mix, groups, preamp, EQ, gate and dynamics by strip-relative address ("mix/05/level"): what moves with a re-patched input. */
  fields: Record<string, string | number>
}

/** An X Air return strip: the aux return or FX return N. */
export interface ReturnNow {
  /** "rtn/aux", "rtn/2" */
  strip: string
  name: string
  /** The first USB channel of the pair it plays, when its return switch is on. */
  usb?: number
  on: boolean
  faderDb: number
  /** Sends above -oo: 1-6 buses, 7-10 FX sends. */
  sends: number[]
}

/** A channel the stage links to (a mic or a DI on it). */
export interface ChannelLink {
  channel: number
  why: string
}

/** A channel strip a Host FX slot or a monitor on USB holds (it needs values on it), and who. */
export interface HeldChannel {
  channel: number
  holder: PlanText
}

/** An X Air USB send at a channel tap: it records whatever input the strip takes. */
export interface UsbSendNow {
  usb: number
  channel: number
  carries: string
}

/** An FX slot: its effect, the names of its send and return, and who uses it. */
export interface FxSlotNow {
  slot: number
  type: string
  sendName: string
  returnName: string
  insertedOn: string[]
  sentFrom: number[]
}

/** The console before the setup, read from its scene and given to the planner as data (it stays pure). */
export interface MixerNow {
  channels: ChannelNow[]
  /** Channels in use for something else, with what they carry. */
  occupied: Array<{ channel: number; why: string }>
  buses: Array<{ bus: number; name: string; compOn: boolean }>
  dcas: Array<{ number: number; name: string }>
  fx: FxSlotNow[]
  links: ChannelLink[]
  /** X Air: the aux return and the FX returns. */
  returns?: ReturnNow[]
  /** X Air: the USB sends that tap a channel strip. */
  usbSends?: UsbSendNow[]
  /** Channels a Host FX slot or a monitor on USB holds: their inputs stay where they are. */
  held?: HeldChannel[]
}

export interface PlanRequest {
  model: ConsoleModel
  inputs: ConsoleInput[]
  performers?: SetupPerformer[]
  options?: PlanOptions
  current?: MixerNow
}

// ---------- the plan ----------

export interface EqBandPlan {
  band: number
  type: 'LCut' | 'LShv' | 'PEQ' | 'HShv' | 'HCut'
  hz: number
  gainDb: number
  q: number
  why: string
}

export interface GatePlan {
  mode: 'GATE' | 'EXP2' | 'EXP3'
  thrDb: number
  rangeDb: number
  attackMs: number
  holdMs: number
  releaseMs: number
  why: string
}

export interface CompPlan {
  ratio: string
  thrDb: number
  attackMs: number
  releaseMs: number
  kneeDb: number
  why: string
}

export interface Send {
  to: number
  levelDb: number
}

export type ProcessingSection = 'hpf' | 'eq' | 'gate' | 'comp'

export interface ChannelPlan {
  channel: number
  name: string
  role: InputRole
  /** The channel it arrives on before the setup (its source moves with it). */
  fromChannel: number
  performer?: string
  color: string
  icon: number
  /** The odd channel of a stereo pair links to the next one. */
  linked?: boolean
  pan: number
  /** Off for a click (never in the PA). */
  toMain: boolean
  hpf: { on: boolean; hz: number; why: string }
  eq: EqBandPlan[]
  gate?: GatePlan
  comp?: CompPlan
  /** FX slot whose de-esser sits on this channel's insert. */
  deEsser?: { slot: number; side: 'L' | 'R' }
  /** Peak level to set the gain for during the line check, in dBFS. */
  targetPeakDbfs: [number, number]
  dcas: number[]
  muteGroups: number[]
  /** Subgroup bus it reaches the main mix through (X32). */
  subgroup?: number
  monitorSends: Send[]
  fxSends: Send[]
  why: string[]
  micId?: string
  sourceId?: string
  /** Processing left as it is on the strip. */
  kept?: ProcessingSection[]
  /** EQ bands left as they are (a narrow cut found by ear). */
  keptBands?: number[]
  /** Why its main and bus assignments and sends stay as they are (it carries this console's own output). */
  leaveRouting?: string
  /** Fields of the strip the input came from (strip-relative): its sends, fader, mute and kept processing move with it. */
  carried?: Record<string, string | number>
  /** Sends turned off (ambienceSends). */
  sendsOff?: number[]
}

export type BusKind = 'monitor' | 'subgroup' | 'fx-send'

export interface BusPlan {
  bus: number
  name: string
  kind: BusKind
  /** Linked to the next bus as a stereo pair. */
  stereo: boolean
  tap: 'PRE' | 'POST' | 'GRP'
  color: string
  performer?: string
  monitor?: MonitorKind
  /** FX slot (and side) inserted on this bus, e.g. a GEQ on a wedge. */
  insert?: { slot: number; side: 'L' | 'R' | 'LR' }
  /** A wired monitor: a send the plan has no level for stays as it is. */
  existing?: boolean
  hears?: string[]
  /** The mix it has now stays: no send to it is written. */
  keepSends?: boolean
  /** Its name and colour stay. */
  keepName?: boolean
  /** Its compressor is on now and stays. */
  keepComp?: boolean
  why: string
}

export interface GroupPlan {
  number: number
  name: string
  color: string
  members: string[]
  why: string
  /** A DCA the user named: its name and colour stay. */
  keepName?: boolean
}

export interface FxParamPlan {
  par: number
  name: string
  value: number
  unit: string
  percent: number
}

/** The send effects the planner sets up. */
export type FxUse = 'vocal-plate' | 'drum-room' | 'vocal-delay' | 'hall'

export interface FxPlan {
  slot: number
  type: string
  name: string
  /** kept: the slot, its send and its return stay as they are. */
  use: 'send' | 'insert' | 'kept'
  /** A kept slot the user set up. */
  userSet?: boolean
  /** The effect a send slot carries. */
  feeds?: FxUse
  /** The bus (X32) or FX send (X Air) that feeds a send effect. */
  fedBy?: string
  /** FX return strips carrying it back, e.g. ["fxrtn/01", "fxrtn/02"] or ["rtn/1"]. */
  returns: string[]
  params: FxParamPlan[]
  returnEq: EqBandPlan[]
  /** For inserts: the strips it sits on. */
  insertedOn?: string[]
  why: string
}

export interface MatrixPlan {
  matrix: number
  name: string
  kind: 'fill' | 'record'
  why: string
}

export interface LimiterPlan {
  strip: string
  name: string
  thrDb: number
  ratio: string
  attackMs: number
  releaseMs: number
  why: string
}

export interface OutputPlan {
  /** The protection limiter on Main LR. */
  limiters: LimiterPlan[]
  monitorLimiters: number[]
  matrices: MatrixPlan[]
  /** What the setup leaves alone on purpose. */
  kept: string[]
}

/** One person the setup was told about, and what applying it does with them. */
export interface PlannedPerformer {
  performerId: string
  name: string
  role?: PerformerRole
  /** The stage mics they sing into. */
  mics: string[]
  channels: number[]
  monitor?: MonitorKind
  bus?: number
  /** create: new in the book; update: a field changes; link: only the stage link is new. */
  action: 'create' | 'update' | 'link'
  changes?: string[]
}

export interface ConsolePlan {
  model: ConsoleModel
  channels: ChannelPlan[]
  /** Channels left empty after re-patching: named blank and muted. */
  freedChannels: number[]
  buses: BusPlan[]
  dcas: GroupPlan[]
  muteGroups: GroupPlan[]
  fx: FxPlan[]
  outputs: OutputPlan
  /** Strips outside the inputs the setup leaves exactly as they are. */
  kept: string[]
  /** Who applying it saves in the performer book and on the stage. */
  performers?: PlannedPerformer[]
  /** What to know before applying, said in the person's language (plan.setup.* in the client's mixing namespace). */
  warnings: PlanText[]
  /** What the setup can't do over OSC on this model: the user does it by hand. */
  manualSteps: PlanText[]
}

/** One console parameter the plan sets, in human units ("ON", -18, "Vox Plate"). */
export interface Setting {
  address: string
  value: string | number
}

// ---------- the record ----------

/**
 * proposed: planned, nothing written; awaiting-approval: an agent asked to
 * apply it, a person reviews it; applied; undone; superseded: a newer plan
 * replaced it before it was applied.
 */
export type SetupStatus =
  | 'proposed'
  | 'awaiting-approval'
  | 'applied'
  | 'undone'
  | 'superseded'

/** What applying saved in the performer book and on the stage, so undo can take it back. */
export interface SavedPerformers {
  created: string[]
  /** Existing performers, with the fields as they were before. */
  changed: Array<{
    id: string
    role?: PerformerRole
    monitor?: { kind?: MonitorKind; bus?: number }
    wasOnStage: boolean
  }>
  /** The stage's performer links as they were. */
  links: Array<{ performerId: string; micIds: string[]; sourceIds: string[] }>
}

/** A stage mic or source whose channel followed its input. */
export interface StageMove {
  micId?: string
  sourceId?: string
  from: number
  to: number
}

export interface ConsoleSetup {
  id: string
  roomId: string
  status: SetupStatus
  /** The console it was planned on: 'x32', 'xair' or 'practice'. */
  consoleKind: string
  request: PlanRequest
  plan: ConsolePlan
  settings: Setting[]
  diff: { groups: DiffGroup[]; count: number }
  /** Settings this console doesn't have: never written. */
  skipped: string[]
  /** The console's scene lines for every node the setup touches, read just before applying. */
  beforeLines: string[] | null
  /** The settings apply wrote (those that differed). */
  written: Setting[] | null
  changeGroupId: string | null
  performersBefore: SavedPerformers | null
  stageMoves: StageMove[] | null
  createdBy: string
  /** The agent that asked for the user's approval. */
  requestedBy: string | null
  createdAt: number
  appliedAt: number | null
  undoneAt: number | null
}
