import type { MixParamInfo, MixValue } from '~/features/mixing/types'

/** For a numbered setting of a WING's gate, EQ or compressor, the model it is chosen for, among its strip's parameters: the automation sets it on no other. */
export function settingOf(
  info: MixParamInfo,
  params: MixParamInfo[],
): Pick<MixValue, 'setting'> {
  const block = /^(gate|eq|dyn)\/par\/\d+$/.exec(info.param)?.[1]
  const model = params.find(({ param }) => param === `${block}/mode`)?.value
  return block && typeof model === 'string'
    ? { setting: { model, name: info.description, unit: info.unit ?? '' } }
    : {}
}
