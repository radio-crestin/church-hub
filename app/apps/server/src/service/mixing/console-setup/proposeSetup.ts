import { setupGains } from './gains/setupGains'
import { consoleHolders } from './held/consoleHolders'
import { heldAddresses } from './held/heldAddresses'
import { heldLeftWarnings } from './held/heldLeftWarnings'
import { heldReturns } from './held/heldReturns'
import { withHolders } from './held/withHolders'
import { withoutHeld } from './held/withoutHeld'
import { channelSocket } from './mixer/occupiedChannels'
import { readMixerNow } from './mixer/readMixerNow'
import { sceneReader } from './mixer/sceneReader'
import { newSetupId } from './newSetupId'
import { consoleModelOf, LIMITS } from './planner/modelLimits'
import { planConsole } from './planner/planConsole'
import { describeSetupDiff } from './settings/describeSetupDiff'
import { overlaySettings } from './settings/overlaySettings'
import { planSettings } from './settings/planSettings'
import { defaultPerformers } from './stage/defaultPerformers'
import { houseBuses } from './stage/houseBuses'
import { inputsFromStage } from './stage/inputsFromStage'
import { planSetupPerformers } from './stage/planSetupPerformers'
import { stageChannelLinks } from './stage/stageChannelLinks'
import { deleteOldConsoleSetups } from './store/deleteOldConsoleSetups'
import { supersedeOpenSetups } from './store/supersedeOpenSetups'
import { upsertConsoleSetup } from './store/upsertConsoleSetup'
import type {
  ConsoleInput,
  ConsoleSetup,
  PlanOptions,
  PlanRequest,
  SetupPerformer,
} from './types'
import { connectedSession } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import { requireMixerFeature } from '../family/requireMixerFeature'
import { activeEngineSlots } from '../hostfx/engine/activeEngineSlots'
import { readSlots } from '../hostfx/store/readSlots'
import { requireRoom } from '../memory'
import { readStage } from '../stage'
import { getActiveConsole } from '../tools/getActiveConsole'

export interface ProposeInput {
  roomId?: string
  /** The input list; default: the stage's mics and DIs on channels, then the named channels. */
  inputs?: ConsoleInput[]
  /** Who gets a monitor mix; default: the stage's performers, else a wedge per singer. */
  performers?: SetupPerformer[]
  options?: PlanOptions
  /** Suggest preamp gains from a recording: its id, or "newest" for this console's newest. */
  gainsFrom?: string
}

/** This console's Host FX send slots, and what feeds each: the setup adds no effect in their place. */
const hostSlotsOf = (consoleId: string) =>
  readSlots(consoleId).map((s) => ({
    slotId: s.slotId,
    name: s.name,
    ...(s.request.bus !== undefined && { bus: s.request.bus }),
    ...(s.request.fxSend !== undefined && { fxSend: s.request.fxSend }),
  }))

/**
 * Plans a setup for the connected console and saves it as `proposed` (the
 * room's older open plans are superseded, and only its newest setups are
 * kept): reads the whole scene once, lays the console out from the stage and
 * the performers, and diffs the settings against the console now. What a
 * Host FX slot or a monitor on USB holds is left out, with a warning per
 * holder; their channels keep their inputs, and a slot's return channels
 * are not inputs. With hostFx (by default while the Host FX engine runs)
 * the plate, delay and drum room are planned on the computer, added when the
 * setup is applied; gainsFrom adds a recording's gain suggestions as manual
 * steps. Nothing is written to the console.
 */
export async function proposeSetup(
  given: ProposeInput,
  createdBy: string,
): Promise<ConsoleSetup> {
  requireMixerFeature('consoleSetup')
  const session = connectedSession()
  const kind = session.address.kind
  const model = consoleModelOf(kind)
  const room = requireRoom(given.roomId)
  const stage = readStage(room.id)
  const lines = await session.driver.getSnapshotScn()
  const consoleId = getActiveConsole().console?.id
  const hostFx = given.options?.hostFx ?? activeEngineSlots.size > 0
  if (hostFx && !consoleId)
    throw new MixingInputError(
      'Host FX are kept per saved console: choose the console in Settings › Mixing › Devices, or plan with hostFx: false.',
    )
  const holders = consoleHolders(consoleId)
  const read = sceneReader(lines, kind)
  const returns = heldReturns(holders)
  const inputs =
    given.inputs ??
    inputsFromStage(stage, read, LIMITS[model].channels).filter(
      (input) => !returns.some((r) => r.channel === input.channel),
    )
  if (inputs.length === 0)
    throw new MixingInputError(
      'No inputs to lay out: put the mics and DIs on the stage with their channels (room_set_mic, room_set_source), name the channels, or pass inputs.',
    )
  const performers = given.performers ?? defaultPerformers(stage, read, model)
  const house = houseBuses(room, consoleId, LIMITS[model].buses)
  const now = withHolders(
    readMixerNow(lines, kind, stageChannelLinks(stage)),
    holders,
  )
  const request: PlanRequest = {
    model,
    inputs,
    ...(performers.length && { performers }),
    options: { ...given.options, hostFx },
    ...(house.length && { houseBuses: house }),
    current: consoleId ? { ...now, hostSlots: hostSlotsOf(consoleId) } : now,
  }
  const plan = planConsole(request)
  if (given.gainsFrom) plan.gains = await setupGains(plan, given.gainsFrom)
  const planned = planSetupPerformers(stage, inputs, performers)
  if (planned.length) plan.performers = planned
  const { free: settings, left } = withoutHeld(
    planSettings(plan, (ch) => channelSocket(read, model, ch)),
    heldAddresses(holders),
  )
  plan.warnings.push(...heldLeftWarnings(left))
  const overlay = overlaySettings(lines, settings, kind)
  supersedeOpenSetups(room.id)
  // The record keeps the request without the console as it was (large): apply reads the console again.
  const { current: _current, ...kept } = request
  const setup = upsertConsoleSetup({
    id: newSetupId(),
    roomId: room.id,
    status: 'proposed',
    consoleKind: kind,
    request: kept,
    plan,
    settings,
    diff: describeSetupDiff(lines, overlay.lines, kind),
    skipped: overlay.skipped,
    beforeLines: null,
    written: null,
    changeGroupId: null,
    performersBefore: null,
    stageMoves: null,
    createdBy,
    requestedBy: null,
    createdAt: Date.now(),
    appliedAt: null,
    undoneAt: null,
  })
  deleteOldConsoleSetups(room.id)
  return setup
}
