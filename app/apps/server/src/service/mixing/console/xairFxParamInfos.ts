import {
  type FxParamDef,
  fxParams,
  type ParameterType,
} from '@church-hub/mixer-osc'

import type { ConsoleSession } from './consoleSession'
import type { MixParamInfo } from './readTargetParams'
import { mixingLogger } from '../logger'

const PAR = /^par\/(\d{2})$/

/** The effect each slot's known parameter values were read for, per connection. */
const readFor = new WeakMap<ConsoleSession, Map<string, string>>()

const usable = (raw: string | number | undefined) =>
  raw !== undefined && (typeof raw === 'string' || Number.isFinite(raw))

/**
 * Asks the console for the parameters it has no usable value of: all of
 * them once the slot holds another effect (loading one resets them), else
 * the choices a scene read can't give ("1/4" isn't a number). The answers
 * are Church Hub's own reads (OwnWrites), never an operator's moves.
 */
async function readFxParams(
  session: ConsoleSession,
  slot: string,
  type: string,
  addresses: string[],
): Promise<void> {
  const types = readFor.get(session) ?? new Map<string, string>()
  readFor.set(session, types)
  const retyped = types.has(slot) && types.get(slot) !== type
  types.set(slot, type)
  for (const address of addresses) {
    if (!retyped && usable(session.values.get(address))) continue
    // Church Hub's own read: what it answers (a new effect's defaults) is
    // nobody's move of the parameter.
    session.ownWrites.announce([address])
    const answer = await session.driver
      .getParameter(address)
      .catch((error: unknown) => {
        mixingLogger.debug('The console did not answer', { address, error })
        return null
      })
    if (!answer) continue
    session.ownWrites.confirm(address, answer.value)
    session.values.set(address, answer.value)
  }
}

/** A parameter's scale as the controls take it: a choice's words, a log or a stepped linear range. */
function fxParamType(def: FxParamDef): ParameterType {
  if (def.choice) return { kind: 'enum', values: [...(def.choices ?? [])] }
  if (def.log) {
    return { kind: 'logf', min: def.min, max: def.max, steps: def.steps }
  }
  return {
    kind: 'linf',
    min: def.min,
    max: def.max,
    step: (def.max - def.min) / (def.steps - 1),
  }
}

/** The value as read: a choice's word ("1/4") whether the console gave it or its index, else the number. */
export function fxParamValue(
  def: FxParamDef,
  raw: string | number | undefined,
): MixParamInfo['value'] {
  if (raw === undefined) return null
  if (def.choice) {
    return typeof raw === 'number' ? (def.choices?.[raw] ?? null) : raw
  }
  const value = Number(raw)
  return Number.isFinite(value) ? value : null
}

/**
 * An X Air effect slot's parameters in the units of the effect it holds
 * (xair-fx-table): each `par/NN` named ("Decay"), with its unit and range,
 * and only as many as that effect has. The catalogue's placeholder for
 * them can't say what they are, since that depends on the slot's type.
 * A choice comes as its words; it is written as its index.
 */
export async function xairFxParamInfos(
  infos: MixParamInfo[],
  session: ConsoleSession,
): Promise<MixParamInfo[]> {
  const typeInfo = infos.find((info) => info.param === 'type')
  const type = typeInfo?.value
  const defs = typeof type === 'string' ? fxParams(type) : []
  if (typeInfo && typeof type === 'string') {
    const slot = typeInfo.address.replace(/\/type$/, '')
    await readFxParams(
      session,
      slot,
      type,
      defs.map((def) => `${slot}/par/${String(def.index).padStart(2, '0')}`),
    )
  }
  return infos.flatMap((info) => {
    const par = PAR.exec(info.param)
    if (!par?.[1]) return [info]
    const def = defs[Number(par[1]) - 1]
    if (!def) return []
    return [
      {
        ...info,
        description: def.name,
        unit: def.unit || null,
        type: fxParamType(def),
        value: fxParamValue(def, session.values.get(info.address)),
      },
    ]
  })
}
