import { currentSession } from './consoleConnection'
import { MixingInputError } from './mixingErrors'
import { mixParamAddress } from './mixValueAddress'
import { modelBlocks } from './modelBlocks'
import { namedSettingNow } from './namedSetting'
import { mixerFamily } from '../family/mixerFamily'
import type { MixValue } from '../types'

/**
 * Values kept to be written later (an automation, a proposal), each numbered
 * setting of a WING with the model it is of: the one the same values load,
 * else the one its block holds now. On another mixer, as they came.
 */
export function withModels(values: MixValue[]): MixValue[] {
  const session = currentSession()
  if (!session || mixerFamily(session.address.kind) !== 'wing') return values
  const { kind } = session.address
  const addressOf = ({ target, param }: MixValue): string | null => {
    try {
      return mixParamAddress(kind, target, param)
    } catch (error) {
      // Another mixer's (an X Air's FX sends).
      if (error instanceof MixingInputError) return null
      throw error
    }
  }
  const loading = new Map(
    values.map((value) => [addressOf(value), String(value.value)]),
  )
  return values.map((value) => {
    const address = addressOf(value)
    const place = address && modelBlocks(kind).placeOf(address)
    if (!place || value.setting) return value
    const setting = namedSettingNow(value, loading.get(place.typeAddress))
    return setting ? { ...value, setting } : value
  })
}
