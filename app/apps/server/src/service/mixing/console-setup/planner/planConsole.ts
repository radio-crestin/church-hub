import { addInserts } from './addInserts'
import { ambienceSends } from './ambienceSends'
import { carryMoved } from './carryMoved'
import type { Draft } from './draft'
import { freedChannels } from './freedChannels'
import { fxUnsent } from './fxUnsent'
import { heldKeepsOrder } from './heldKeepsOrder'
import { hostFxNotes } from './hostFxNotes'
import { houseSends } from './houseSends'
import { keptStrips } from './keptStrips'
import { loopCheck } from './loopCheck'
import { LIMITS } from './modelLimits'
import { movedWarnings } from './movedWarnings'
import { normalizeInputs } from './normalizeInputs'
import { placeChannels } from './placeChannels'
import { planBuses } from './planBuses'
import { planDcas } from './planDcas'
import { planFx } from './planFx'
import { planHostFx } from './planHostFx'
import { planMuteGroups } from './planMuteGroups'
import { planOutputs } from './planOutputs'
import { planProcessing } from './planProcessing'
import { processingWarnings } from './processingWarnings'
import { routeChannels } from './routeChannels'
import type { ConsolePlan, KeepExisting, PlanRequest } from '../types'

/**
 * Re-patching is for a console being set up, not one in use: off by default
 * on X Air (its USB sends and recordings follow the strip, not the input) and
 * when a performer keeps a wired mix (a moved input would take another
 * input's wedge level). Never while a Host FX slot or a monitor holds a
 * channel (heldKeepsOrder).
 */
const defaultReorder = (request: PlanRequest) =>
  request.model !== 'xair' &&
  !(request.performers ?? []).some(
    (p) => p.bus !== undefined && (p.keepSends ?? true),
  )

function keepOptions(
  given: boolean | KeepExisting | undefined,
): Required<KeepExisting> {
  if (typeof given === 'boolean')
    return { dcas: given, fx: given, buses: given }
  return {
    dcas: given?.dcas ?? true,
    fx: given?.fx ?? true,
    buses: given?.buses ?? true,
  }
}

/**
 * The whole-console layout from the inputs and the performers, within the
 * model's limits: channel order, names, colours, processing, monitor mixes,
 * subgroups, FX, DCAs, mute groups and output protection. Pure: it reads and
 * writes nothing; planSettings turns the plan into console parameters. It
 * never sets preamp gain, phantom power, channel faders or mutes.
 */
export function planConsole(request: PlanRequest): ConsolePlan {
  const limits = LIMITS[request.model]
  const inputs = normalizeInputs(request.inputs, limits)
  const now = request.current
  const draft: Draft = {
    request,
    model: request.model,
    limits,
    inputs,
    warnings: [],
    manualSteps: [],
    reorder:
      !now?.held?.length &&
      (request.options?.reorder ?? defaultReorder(request)),
    reorderDefaulted: request.options?.reorder === undefined,
    ...(now && { now }),
    occupied: new Map(
      (now?.occupied ?? [])
        .filter((o) => !inputs.some((i) => i.channel === o.channel))
        .map((o) => [o.channel, o.why]),
    ),
    keep: keepOptions(request.options?.keepExisting),
    processing: { replaced: [], cuts: [] },
  }
  heldKeepsOrder(draft)
  const channels = placeChannels(draft)
  for (const c of channels)
    planProcessing(draft, c, request.options?.processing)
  processingWarnings(draft)
  for (const c of channels) loopCheck(draft, c)
  const rack = planFx(draft)
  const host = request.options?.hostFx
    ? planHostFx(draft, channels, rack)
    : { fx: rack, hostFx: [] }
  const { hostFx } = host
  const fx = fxUnsent(draft, host.fx)
  hostFxNotes(draft, fx, hostFx)
  const freed = freedChannels(channels)
  const buses = planBuses(draft, channels, fx, hostFx)
  routeChannels(draft, channels, buses, fx, hostFx)
  for (const c of channels) carryMoved(draft, c)
  houseSends(draft, channels)
  ambienceSends(draft, channels, buses)
  movedWarnings(draft, channels, freed)
  addInserts(draft, channels, buses, fx)
  const dcas = planDcas(draft, channels, fx, hostFx)
  const muteGroups = planMuteGroups(draft, channels, fx, hostFx)
  const house = request.houseBuses ?? []
  return {
    model: request.model,
    channels,
    freedChannels: freed,
    buses,
    dcas,
    muteGroups,
    fx,
    hostFx,
    ...(house.length && { houseBuses: house }),
    outputs: planOutputs(draft, buses),
    kept: keptStrips(draft),
    warnings: draft.warnings,
    manualSteps: draft.manualSteps,
  }
}
