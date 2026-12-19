import type { Draft } from './draft'
import type { HostFxSpec } from './hostFxSpecs'
import { LIMITS } from './modelLimits'
import { channelStrip } from './stripPaths'
import { slotIdFor } from '../../hostfx/plan/stripNames'
import type { FxPlan, FxUse, HostFxSlotPlan, HostReturnTo } from '../types'

const returnWords = (returnTo: HostReturnTo) =>
  returnTo === 'aux'
    ? 'the aux return'
    : typeof returnTo === 'object'
      ? `FX return ${returnTo.number} (a free USB pair; FX${returnTo.number} is not heard while it plays)`
      : `ch ${returnTo}-${returnTo + 1}`

/**
 * A Host FX send effect taking over a console slot's send (X32 its FX bus,
 * X Air its FX send), so the channels' sends stay the same, back in stereo on
 * `returnTo`: what host_fx_routing_apply and host_fx_add are given.
 */
export function hostFxSlot(
  draft: Draft,
  slot: FxPlan,
  use: FxUse,
  spec: HostFxSpec,
  returnTo: HostReturnTo,
): HostFxSlotPlan {
  const feed =
    draft.model === 'x32'
      ? { bus: LIMITS.x32.fxBuses[slot.slot - 1] }
      : { fxSend: slot.slot }
  const tempoBpm = draft.request.options?.tempoBpm
  const params = use === 'vocal-delay' && tempoBpm ? { bpm: tempoBpm } : null
  const returns =
    returnTo === 'aux'
      ? ['rtn/aux']
      : typeof returnTo === 'object'
        ? [`rtn/${returnTo.number}`]
        : [channelStrip(returnTo), channelStrip(returnTo + 1)]
  const tempo =
    use === 'vocal-delay'
      ? ` Tempo ${tempoBpm ? `${tempoBpm} BPM` : 'from each song (host_fx_set bpm)'}.`
      : ''
  return {
    slotId: slotIdFor(spec.name),
    name: spec.name,
    feeds: use,
    replaces: slot.slot,
    fedBy: slot.fedBy ?? '',
    returns,
    routing: {
      kind: 'send',
      name: spec.name,
      ...feed,
      returnTo,
      stereo: true,
    },
    effect: {
      effect: spec.effect,
      preset: spec.preset,
      ...(params && { params }),
    },
    why: `${spec.why}. On the computer, fed by ${slot.fedBy} (the channels' sends to FX${slot.slot}), back in stereo on ${returnWords(returnTo)}.${tempo}`,
  }
}
