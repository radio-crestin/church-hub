import type { FxParamDef, ParameterType } from '@church-hub/mixer-osc'

import type { ConsoleSession } from './consoleSession'
import { modelBlocks, parAddress } from './modelBlocks'
import { readOwn } from './readOwn'
import type { MixParamInfo } from './readTargetParams'
import { mixingLogger } from '../logger'

/** The model each block's known parameter values were read for, per connection. */
const readFor = new WeakMap<ConsoleSession, Map<string, string>>()

const usable = (raw: string | number | undefined) =>
  raw !== undefined && (typeof raw === 'string' || Number.isFinite(raw))

/**
 * Asks the console for the parameters it has no usable value of: all of
 * them once the block holds another model (loading one resets them), else
 * the choices a scene read can't give ("1/4" isn't a number). The answers
 * are Church Hub's own reads (OwnWrites), never an operator's moves.
 */
async function readModelParams(
  session: ConsoleSession,
  typeAddress: string,
  model: string,
  addresses: string[],
): Promise<void> {
  const types = readFor.get(session) ?? new Map<string, string>()
  readFor.set(session, types)
  const retyped = types.has(typeAddress) && types.get(typeAddress) !== model
  types.set(typeAddress, model)
  for (const address of addresses) {
    if (!retyped && usable(session.values.get(address))) continue
    // Church Hub's own read: what it answers (a new model's defaults) is
    // nobody's move of the parameter.
    await readOwn(session, address).catch((error: unknown) => {
      mixingLogger.debug('The console did not answer', { address, error })
    })
  }
}

/** A parameter's scale as the controls take it: a choice's words, a log or a stepped linear range. */
function modelParamType(def: FxParamDef): ParameterType {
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
export function modelParamValue(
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

/** Dual effects' sides: FAC1M works on the middle and the sides of a stereo pair, the others on two channels. */
const sidesOf = (type: string) =>
  type === 'FAC1M' ? ['Mid', 'Side'] : ['A', 'B']

/**
 * Each parameter's name, told apart where the effect repeats it: a dual
 * effect's two sides ("Gain A", "Gain B"), a combinator's bands ("BdLock 3").
 * Behringer's list names them alike; X AIR Edit shows them side by side.
 */
function modelParamLabels(type: string, defs: FxParamDef[]): string[] {
  const names = defs.map((def) => def.name.replace(/\s+/g, ' ').trim())
  const counts = new Map<string, number>()
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1)
  const seen = new Map<string, number>()
  return names.map((name) => {
    const count = counts.get(name) ?? 1
    if (count === 1) return name
    const nth = seen.get(name) ?? 0
    seen.set(name, nth + 1)
    return count === 2 ? `${name} ${sidesOf(type)[nth]}` : `${name} ${nth + 1}`
  })
}

/** The addresses among these that say which model a block holds, each with the model, once the driver knows what it is made of. */
async function modelsIn(
  infos: MixParamInfo[],
  session: ConsoleSession,
): Promise<Map<string, string>> {
  const { holdsModel } = modelBlocks(session.address.kind)
  const models = new Map<string, string>()
  for (const { address, value } of infos) {
    if (!holdsModel(address) || typeof value !== 'string') continue
    await session.driver.loadModel?.(address).catch((error: unknown) => {
      mixingLogger.warn('The console did not say what it holds', {
        address,
        error: String(error),
      })
    })
    models.set(address, value)
  }
  return models
}

/**
 * A target's parameters with those of the models it holds (an effect slot's
 * effect, a WING's gate, EQ and compressor) named ("Decay"), in their own
 * units and ranges, and only as many as the model has. The catalogue's
 * placeholders for them can't say what they are, since that depends on the
 * model. A choice comes as its words; it is written as its index. A number
 * carries the model's own starting value where it is known (`defaultValue`,
 * what a double-click puts back) and its unit, empty when it has none. The
 * controls of a model that isn't loaded now are left out.
 */
export async function modelParamInfos(
  infos: MixParamInfo[],
  session: ConsoleSession,
): Promise<MixParamInfo[]> {
  const { placeOf, paramsOf, namedModelOf } = modelBlocks(session.address.kind)
  const models = await modelsIn(infos, session)
  const shown = new Map<string, { def: FxParamDef; label: string }>()
  for (const [typeAddress, model] of models) {
    const defs = paramsOf(typeAddress, model)
    const labels = modelParamLabels(model, defs)
    const addresses = defs.map((def) => parAddress(typeAddress, def.index))
    await readModelParams(session, typeAddress, model, addresses)
    defs.forEach((def, i) =>
      shown.set(addresses[i] as string, { def, label: labels[i] ?? def.name }),
    )
  }
  return infos.flatMap((info) => {
    const named = namedModelOf(info.address)
    if (named) {
      return models.get(named.typeAddress) === named.model ? [info] : []
    }
    if (!placeOf(info.address)) return [info]
    const param = shown.get(info.address)
    if (!param) return []
    const { def, label } = param
    return [
      {
        ...info,
        description: label,
        unit: def.unit,
        type: modelParamType(def),
        value: modelParamValue(def, session.values.get(info.address)),
        ...(!def.choice &&
          def.default !== undefined && { defaultValue: def.default }),
      },
    ]
  })
}
