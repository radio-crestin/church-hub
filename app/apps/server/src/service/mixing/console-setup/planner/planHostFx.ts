import type { Draft } from './draft'
import { freeChannelPairs } from './freeChannelPairs'
import { hostBlockWarnings } from './hostBlockWarnings'
import { hostFxSlot } from './hostFxSlot'
import { HOST_FX_SPECS } from './hostFxSpecs'
import { hostMixerSlot } from './hostMixerSlot'
import { returnInUse } from './returnInUse'
import { setupText } from './setupText'
import { rawText } from '../../planText/rawText'
import type {
  ChannelPlan,
  FxPlan,
  HostFxSlotPlan,
  HostReturnTo,
  MixerNow,
} from '../types'

export interface HostFxSetup {
  fx: FxPlan[]
  hostFx: HostFxSlotPlan[]
}

/** A Host FX slot already on this console takes this effect's place (its id, or the send that feeds it). */
const alreadyThere = (now: MixerNow | undefined, h: HostFxSlotPlan) =>
  (now?.hostSlots ?? []).find(
    (s) =>
      s.slotId === h.slotId ||
      (s.bus !== undefined && s.bus === h.routing.bus) ||
      (s.fxSend !== undefined && s.fxSend === h.routing.fxSend),
  )

/**
 * Moves the send effects the computer does better (vocal plate, vocal delay,
 * drum room) onto Host FX, each taking over its console slot's send. X Air:
 * back on the return of the slot it replaces (unless that plays USB already),
 * else on a spare slot's free return, else on the aux return when it is free,
 * else on two free channels; X32: on two free channels, from the top. Pure.
 */
export function planHostFx(
  draft: Draft,
  channels: ChannelPlan[],
  fx: FxPlan[],
): HostFxSetup {
  const pairs = freeChannelPairs(draft, channels)
  const returns = draft.now?.returns
  const now = (strip: string) => returns?.find((r) => r.strip === strip)
  const taken = new Set<string>()
  const ownFree = (strip: string) =>
    !taken.has(strip) && now(strip)?.usb === undefined
  const spareFree = (strip: string) => {
    const r = now(strip)
    return !taken.has(strip) && (!r || returnInUse(r).length === 0)
  }
  const spares = fx
    .filter((f) => f.use === 'kept' && !f.userSet)
    .map((f) => `rtn/${f.slot}`)
  const hostFx: HostFxSlotPlan[] = []
  for (const [use, spec] of HOST_FX_SPECS) {
    const slot = fx.find((f) => f.use === 'send' && f.feeds === use)
    if (!slot) continue
    let returnTo: HostReturnTo | undefined
    if (draft.model === 'xair') {
      const own = `rtn/${slot.slot}`
      const strip = ownFree(own)
        ? own
        : (spares.find(spareFree) ??
          (spareFree('rtn/aux') ? 'rtn/aux' : undefined))
      if (strip) {
        taken.add(strip)
        returnTo =
          strip === 'rtn/aux'
            ? 'aux'
            : { kind: 'fxreturn', number: Number(strip.slice(4)) }
      }
    }
    returnTo ??= pairs[0]
    if (returnTo === undefined) {
      draft.warnings.push(
        setupText(
          draft.model === 'xair' ? 'hostFxNoReturnXair' : 'hostFxNoReturn',
          { name: rawText(spec.name), slot: slot.slot },
        ),
      )
      continue
    }
    const planned = hostFxSlot(draft, slot, use, spec, returnTo)
    const there = alreadyThere(draft.now, planned)
    if (there) {
      if (typeof returnTo === 'object' || returnTo === 'aux')
        taken.delete(planned.returns[0] ?? '')
      draft.warnings.push(
        setupText('hostFxExists', {
          name: rawText(spec.name),
          slot: rawText(there.name),
        }),
      )
      continue
    }
    if (typeof returnTo === 'number') pairs.shift()
    hostFx.push(planned)
  }
  const channelsBack = hostFx.flatMap((h) =>
    typeof h.routing.returnTo === 'number'
      ? [h.routing.returnTo, h.routing.returnTo + 1]
      : [],
  )
  if (draft.model === 'x32')
    draft.warnings.push(...hostBlockWarnings(channels, channelsBack))
  return { fx: fx.map((f) => hostMixerSlot(f, hostFx)), hostFx }
}
