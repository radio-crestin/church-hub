import { hostFxTarget } from './hostFxTarget'
import type { HostFxValue } from './types'
import { MixingInputError } from '../../console/mixingErrors'
import type { MixValueInput } from '../../mcp/schemas'
import { activeMixer } from '../../mixers/activeMixer'
import { slotEffect } from '../chain/slotEffect'
import { findBuiltInEffect } from '../effects/builtInEffect'
import { savedSlot } from '../slots/savedSlot'

export const HOST_FX_KEY = 'hostfx:'

/** A built-in effect's parameter as the change log names it, checked against the catalog. */
function builtInParam(type: string, id: string, value: unknown): string {
  const wanted = id.toLowerCase()
  const param = findBuiltInEffect(type)?.params.find(
    (p) => p.id === id || p.name.toLowerCase() === wanted,
  )
  if (!param || param.meter) {
    throw new MixingInputError(
      `The ${type} effect has no parameter "${id}" (host_fx_effects lists them).`,
    )
  }
  const n = Number(value)
  if (!Number.isFinite(n) || n < param.min || n > param.max) {
    throw new MixingInputError(
      `${param.name} goes from ${param.min} to ${param.max}${param.unit ? ` ${param.unit}` : ''}.`,
    )
  }
  return `param/${param.id}`
}

/**
 * An agent's proposed Host FX value (`hostfx:<slotId>:<effectId>`, the
 * connected console's slot) as the change log writes it: `bypass` (true or
 * false), or a parameter by its id or name, a built-in one within its range or an
 * installed plug-in's (`plugin/<id>`).
 */
export function hostFxProposalValue({
  target,
  param,
  value,
}: MixValueInput): HostFxValue {
  const [, slotId, effectId] = target.split(':')
  const consoleId = activeMixer()?.id
  if (!consoleId) {
    throw new MixingInputError(
      'No console is chosen: Host FX slots belong to one (osc_connect_device).',
      'noConsole',
    )
  }
  if (!slotId) {
    throw new MixingInputError(
      'A Host FX target is like hostfx:<slotId>:<effectId> (host_fx_slots lists them).',
    )
  }
  const slot = savedSlot(consoleId, slotId)
  const effect = slotEffect(slot, effectId)
  const named = param.replace(/^(param|plugin)\//, '')
  const builtIn = findBuiltInEffect(effect.effect) !== undefined
  if (param === 'bypass' && typeof value !== 'boolean') {
    throw new MixingInputError('A bypass is true or false.')
  }
  if (param !== 'bypass' && !builtIn && !Number.isFinite(Number(value))) {
    throw new MixingInputError("A plug-in's parameter is a number.")
  }
  const logged =
    param === 'bypass'
      ? param
      : builtIn
        ? builtInParam(effect.effect, named, value)
        : `plugin/${named}`
  return {
    target: hostFxTarget(slot, effect),
    param: logged,
    value: param === 'bypass' ? value : Number(value),
  }
}
