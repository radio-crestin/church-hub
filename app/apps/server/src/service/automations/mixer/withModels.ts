import { consoleTakes } from './drivers/consoleTakes'
import { currentSession } from '../../mixing/console/consoleConnection'
import { currentValue } from '../../mixing/console/currentValue'
import { mixParamAddress } from '../../mixing/console/mixValueAddress'
import { modelBlocks } from '../../mixing/console/modelBlocks'
import { namedSettingNow } from '../../mixing/console/namedSetting'
import { mixerFamily } from '../../mixing/family/mixerFamily'
import { activeMixer } from '../../mixing/mixers/activeMixer'
import type { MixerRef } from '../../mixing/mixers/types'
import type { MixValue } from '../../mixing/types'

/**
 * The values of an automation for `mixer`, each numbered setting of a WING
 * with the model it is of: the one the automation loads, else the one its
 * block holds now. As they came when that mixer isn't the one connected.
 */
export async function withModels(
  values: MixValue[],
  mixer: MixerRef | null,
): Promise<MixValue[]> {
  const session = currentSession()
  if (!session || mixerFamily(session.address.kind) !== 'wing') return values
  if (mixer && mixer.id !== activeMixer()?.id) return values
  const { kind } = session.address
  const { placeOf } = modelBlocks(kind)
  const own = values.filter((value) => consoleTakes(kind, value))
  const addressOf = ({ target, param }: MixValue) =>
    mixParamAddress(kind, target, param)
  const named: MixValue[] = []
  for (const value of values) {
    const place =
      value.setting || !own.includes(value) ? null : placeOf(addressOf(value))
    if (!place) {
      named.push(value)
      continue
    }
    const loading = own.findLast((one) => addressOf(one) === place.typeAddress)
    const model = String(
      loading?.value ?? (await currentValue(session, place.typeAddress)),
    )
    const setting = namedSettingNow(value, model)
    named.push(setting ? { ...value, setting } : value)
  }
  return named
}
