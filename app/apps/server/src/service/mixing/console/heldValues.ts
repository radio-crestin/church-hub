import { connectedSession } from './consoleConnection'
import type { ConsoleSession } from './consoleSession'
import { currentValue } from './currentValue'
import { mixParamAddress } from './mixValueAddress'
import { modelBlocks } from './modelBlocks'
import { settingRefusal } from './settingRefusal'
import { mixerFamily } from '../family/mixerFamily'
import type { MixValue } from '../types'

/** Whether `model` has this numbered setting and takes this value of it; true while what it is made of isn't known. */
async function takesSetting(
  session: ConsoleSession,
  { typeAddress, index }: { typeAddress: string; index: number },
  model: string,
  { value }: MixValue,
): Promise<boolean> {
  await session.driver.loadModel?.(typeAddress)
  const params = modelBlocks(session.address.kind).paramsOf(typeAddress, model)
  const loaded = String(await currentValue(session, typeAddress)) === model
  const def = params.find((param) => param.index === index)
  return def
    ? settingRefusal(def, value) === null
    : !loaded && params.length === 0
}

/**
 * Of these values, written together, those whose block then holds the model
 * they are for, the models before their settings: a compressor's threshold is
 * none of a WING's "76 Limiter Amp", and the second knob of one model is
 * another thing on the next. On the other mixers, all of them as they came.
 */
export async function heldValues(values: MixValue[]): Promise<MixValue[]> {
  const session = connectedSession()
  const { kind } = session.address
  if (mixerFamily(kind) !== 'wing') return values
  const { holdsModel, namedModelOf, placeOf } = modelBlocks(kind)
  const addressOf = ({ target, param }: MixValue) =>
    mixParamAddress(kind, target, param)
  const models = values.filter((value) => holdsModel(addressOf(value)))
  const loading = new Map(
    models.map((value) => [addressOf(value), String(value.value)]),
  )
  const held: MixValue[] = [...models]
  for (const value of values) {
    if (models.includes(value)) continue
    const address = addressOf(value)
    const named = namedModelOf(address)
    const place = placeOf(address)
    const block = named ?? place
    if (!block) {
      held.push(value)
      continue
    }
    const { typeAddress } = block
    const model =
      loading.get(typeAddress) ??
      String(await currentValue(session, typeAddress))
    const wants = named?.model ?? value.setting?.model ?? model
    if (wants !== model) continue
    if (!place || (await takesSetting(session, place, model, value)))
      held.push(value)
  }
  return held
}
