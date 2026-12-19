import type { Draft } from './draft'
import { fxPreset } from './fxPreset'
import {
  sendFx,
  slotLabel,
  unusedFx,
  usersFxPlan,
  xairWedgeGeq,
} from './fxSlotPlans'
import { HOST_KIT_SENDS } from './hostFxSpecs'
import { monitorsOf } from './monitorsOf'
import { setupText } from './setupText'
import type { PlanText } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import type { FxPlan, FxSlotNow, FxUse } from '../types'

/** Each send effect's own slot (X32: fed by buses 13-16), in order of what the audience misses most. */
const SEND_FX: Array<[FxUse, number]> = [
  ['vocal-plate', 1],
  ['drum-room', 2],
  ['vocal-delay', 3],
  ['hall', 4],
]

/** What a wanted slot carries: a send effect, or (X Air with wedges) the wedge GEQ. */
interface FxWish {
  slot: number
  use: FxUse | 'wedge-geq'
}

/** Slots the user set up (kept by default): a named send or return, an insert, or (not re-patching) channels sending to it. */
function usersFx(draft: Draft): Map<number, FxSlotNow> {
  if (!draft.keep.fx || !draft.now) return new Map()
  const inUse = (f: FxSlotNow) =>
    Boolean(f.sendName || f.returnName) ||
    f.insertedOn.length > 0 ||
    (!draft.reorder && f.sentFrom.length > 0)
  return new Map(
    draft.now.fx
      .filter((f) => f.slot <= draft.limits.sendFx && f.type && inUse(f))
      .map((f) => [f.slot, f]),
  )
}

function noSlotFor(draft: Draft, wish: FxWish): PlanText {
  if (draft.model === 'xair' && wish.use === 'hall')
    return setupText('xairNoHall')
  return setupText('noFxSlot', { fx: setupText(`fx.${wish.use}`) })
}

function usersSlotStep(wish: FxWish, f: FxSlotNow): PlanText {
  return setupText(wish.use === 'wedge-geq' ? 'usersSlotGeq' : 'usersSlotFx', {
    slot: f.slot,
    what: rawText(slotLabel(f)),
    fx: setupText(`fx.${wish.use}`),
  })
}

/**
 * The send effects: one only when something on stage sends to it (with Host
 * FX the whole kit sends to the drum room), each on its own slot; an effect
 * whose slot is taken goes on a slot nothing else wants. A slot with nothing
 * to carry stays as it is on the console.
 */
export function planFx(draft: Draft): FxPlan[] {
  const sent = new Set(
    draft.inputs.flatMap((input) => Object.keys(input.rule.fx) as FxUse[]),
  )
  if (
    draft.request.options?.hostFx &&
    draft.inputs.some((i) => HOST_KIT_SENDS[i.role] !== undefined)
  )
    sent.add('drum-room')
  const wishes: FxWish[] = SEND_FX.filter(([use]) => sent.has(use)).map(
    ([use, slot]) => ({ use, slot }),
  )
  if (
    draft.model === 'xair' &&
    monitorsOf(draft).some((p) => p.monitor === 'wedge')
  ) {
    const hall = wishes.findIndex((w) => w.use === 'hall')
    wishes.splice(hall === -1 ? wishes.length : hall, 0, {
      use: 'wedge-geq',
      slot: 4,
    })
  }
  const users = usersFx(draft)
  const free = new Set(
    Array.from({ length: draft.limits.sendFx }, (_, i) => i + 1).filter(
      (slot) => !users.has(slot),
    ),
  )
  const placed = new Map<number, FxWish>()
  for (const wish of wishes) {
    if (!free.has(wish.slot)) continue
    placed.set(wish.slot, wish)
    free.delete(wish.slot)
  }
  const placedWishes = [...placed.values()]
  for (const wish of wishes.filter((w) => !placedWishes.includes(w))) {
    // Not onto another slot when the user's effect holds this one: the channels may already send to it for the same job.
    const user = users.get(wish.slot)
    if (user) {
      draft.manualSteps.push(usersSlotStep(wish, user))
      continue
    }
    const [slot] = free
    if (slot === undefined) {
      draft.warnings.push(noSlotFor(draft, wish))
      continue
    }
    placed.set(slot, wish)
    free.delete(slot)
  }
  return Array.from({ length: draft.limits.sendFx }, (_, i): FxPlan => {
    const slot = i + 1
    const user = users.get(slot)
    if (user) return usersFxPlan(draft, user)
    const wish = placed.get(slot)
    if (!wish) return unusedFx(draft, slot, SEND_FX[i]?.[0] ?? 'hall')
    if (wish.use === 'wedge-geq') return xairWedgeGeq(draft, slot)
    return sendFx(
      draft,
      slot,
      fxPreset(draft.model, wish.use, draft.request.options?.tempoBpm),
    )
  })
}
