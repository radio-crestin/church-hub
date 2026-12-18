// The plan of one FX slot: the user's, left alone, a send effect, or X Air's wedge GEQ.
import type { Draft } from './draft'
import type { FxPreset } from './fxPreset'
import { fxReturnStrips } from './stripPaths'
import type { FxPlan, FxSlotNow, FxUse } from '../types'

export const FX_LABEL: Record<FxUse | 'wedge-geq', string> = {
  'vocal-plate': 'vocal plate',
  'drum-room': 'drum room',
  'vocal-delay': 'vocal delay',
  hall: 'hall',
  'wedge-geq': 'wedge GEQ',
}

const FX_USE_NOTE: Record<FxUse, string> = {
  'vocal-plate': 'every vocal and the acoustic guitar send to it',
  'drum-room': 'snare, toms and percussion send to it',
  'vocal-delay':
    'the lead vocal sends to it; ride the send for the last word of a line',
  hall: 'keys and piano send to it',
}

/** What feeds a send slot: X32 its FX bus, X Air its FX send. */
const fxFeed = (draft: Draft, slot: number) =>
  draft.model === 'x32'
    ? `bus ${draft.limits.fxBuses[slot - 1]}`
    : `FX send ${slot}`

export const slotLabel = (f: FxSlotNow) =>
  `${f.type}${f.returnName || f.sendName ? ` "${f.returnName || f.sendName}"` : ''}`

/** A slot the user set up: kept with its send, its return and the channels' sends to it. */
export function usersFxPlan(draft: Draft, f: FxSlotNow): FxPlan {
  const used = [
    ...(f.sentFrom.length ? [`ch ${f.sentFrom.join(', ')} send to it`] : []),
    ...(f.insertedOn.length ? [`inserted on ${f.insertedOn.join(' + ')}`] : []),
  ]
  const send = f.slot <= draft.limits.sendFx
  return {
    slot: f.slot,
    type: f.type,
    name: f.returnName || f.sendName || f.type,
    use: 'kept',
    userSet: true,
    ...(send && { fedBy: fxFeed(draft, f.slot) }),
    returns: send ? fxReturnStrips(draft.model, f.slot) : [],
    params: [],
    returnEq: [],
    ...(!send && { insertedOn: f.insertedOn }),
    why: `the user's ${slotLabel(f)}${used.length ? ` (${used.join('; ')})` : ''}: kept as it is, with its send, its return and the channels' sends to it`,
  }
}

/** A slot nothing on stage sends to: it stays as it is on the console. */
export function unusedFx(draft: Draft, slot: number, use: FxUse): FxPlan {
  return {
    slot,
    type: draft.now?.fx.find((f) => f.slot === slot)?.type ?? '',
    name: `FX${slot}`,
    use: 'kept',
    fedBy: fxFeed(draft, slot),
    returns: fxReturnStrips(draft.model, slot),
    params: [],
    returnEq: [],
    why: `nothing on stage sends to a ${FX_LABEL[use]}: the slot, its send and its return stay as they are on the console`,
  }
}

export function sendFx(draft: Draft, slot: number, preset: FxPreset): FxPlan {
  return {
    slot,
    type: preset.type,
    name: preset.name,
    use: 'send',
    feeds: preset.use,
    fedBy: fxFeed(draft, slot),
    returns: fxReturnStrips(draft.model, slot),
    params: preset.params,
    returnEq: preset.returnEq,
    why: `${preset.why}. FX${slot}: ${FX_USE_NOTE[preset.use]}`,
  }
}

/** X Air has no insert-only slots: a send slot becomes the wedge GEQ, inserted by hand. */
export function xairWedgeGeq(draft: Draft, slot: number): FxPlan {
  draft.manualSteps.push(
    `X Air: insert FX${slot} (graphic EQ) on the lead singer's wedge bus by hand (X Air Edit → that bus → Insert → FX${slot}); it is set to GEQ here.`,
  )
  if (draft.inputs.some((x) => x.role === 'lead-vocal'))
    draft.warnings.push(
      `X Air: no slot left for a de-esser: FX${slot} is the wedge GEQ (feedback control matters more on wedges). Tame sibilance with -2 dB at 6–8 kHz on the lead vocal if needed.`,
    )
  return {
    slot,
    type: 'GEQ',
    name: 'Wedge GEQ',
    use: 'insert',
    returns: [],
    params: [],
    returnEq: [],
    why: 'a graphic EQ on the loudest wedge notches the frequencies that ring, without touching the vocal in the PA',
  }
}
