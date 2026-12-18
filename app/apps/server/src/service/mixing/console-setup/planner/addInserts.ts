import type { Draft } from './draft'
import { usersFxPlan } from './fxSlotPlans'
import type { BusPlan, ChannelPlan, FxPlan } from '../types'

/** X32 insert slots (FX 5-8): a dual de-esser on the lead vocals, a dual GEQ per two wedges; an insert slot the user uses stays theirs. */
export function addInserts(
  draft: Draft,
  channels: ChannelPlan[],
  buses: BusPlan[],
  fx: FxPlan[],
): void {
  const users = draft.keep.fx
    ? (draft.now?.fx ?? []).filter(
        (f) =>
          draft.limits.insertFx.includes(f.slot) &&
          f.type &&
          f.insertedOn.length > 0,
      )
    : []
  fx.push(...users.map((f) => usersFxPlan(draft, f)))
  const slots = draft.limits.insertFx.filter(
    (slot) => !users.some((f) => f.slot === slot),
  )
  if (slots.length === 0) {
    if (users.length)
      draft.manualSteps.push(
        `The insert slots (FX${draft.limits.insertFx.join(', FX')}) keep the user's effects: no de-esser or wedge GEQs are set up.`,
      )
    return
  }
  const leads = channels.filter((c) => c.role === 'lead-vocal')
  const deEsser = leads.length > 0 ? slots.pop() : undefined
  if (deEsser !== undefined) {
    leads.slice(0, 2).forEach((c, i) => {
      c.deEsser = { slot: deEsser, side: i === 0 ? 'L' : 'R' }
    })
    if (leads.length > 2)
      draft.warnings.push(
        'Only the first two lead vocals get the de-esser (one dual de-esser slot).',
      )
    fx.push({
      slot: deEsser,
      type: 'DES2',
      name: 'Vox De-ess',
      use: 'insert',
      returns: [],
      params: [],
      returnEq: [],
      insertedOn: leads.slice(0, 2).map((c) => `ch ${c.channel}`),
      why: 'a dual de-esser on the lead vocal inserts tames the "s" sounds the compressor and the presence boost bring up',
    })
  }
  const wedges = buses.filter(
    (b) => b.kind === 'monitor' && b.monitor === 'wedge',
  )
  for (let i = 0; i < wedges.length; i += 2) {
    const slot = slots.shift()
    if (slot === undefined) {
      draft.warnings.push(
        `No insert slot left for a GEQ on ${wedges
          .slice(i)
          .map((b) => b.name)
          .join(', ')}.`,
      )
      break
    }
    const pair = wedges.slice(i, i + 2)
    pair.forEach((b, j) => {
      b.insert = { slot, side: j === 0 ? 'L' : 'R' }
    })
    fx.push({
      slot,
      type: 'GEQ2',
      name: 'Wedge GEQ',
      use: 'insert',
      returns: [],
      params: [],
      returnEq: [],
      insertedOn: pair.map((b) => `bus ${b.bus}`),
      why: 'a graphic EQ per wedge (dual: one side each) to notch the frequencies that ring during the ring-out',
    })
  }
}
