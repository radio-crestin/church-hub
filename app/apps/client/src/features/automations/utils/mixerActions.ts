import type { MixValue } from '~/features/mixing/types'
import { targetLabel } from '~/features/mixing/utils/targetLabel'
import { bold } from './bold'
import { isEffectSetting } from './isEffectSetting'
import type { SentenceContext } from './sentenceContext'
import { settingName } from './settingName'
import { settingValue } from './settingValue'
import { someNames } from './someNames'

/** How many volumes and other settings are said one by one. */
const MOST = 3

/** What a mixer automation does, for its sentence: "mute A and B", "set C to -2.0 dB". */
export function mixerActions(
  values: MixValue[],
  context: SentenceContext,
): string[] {
  const { mix, t } = context
  const name = ({ target }: MixValue) => bold(targetLabel(target, mix, t))

  const mutes = values.filter(({ param }) => param === 'on')
  const muted = mutes.filter(({ value }) => value === false).map(name)
  const opened = mutes.filter(({ value }) => value !== false).map(name)
  const effects = values.filter(({ param }) => isEffectSetting(param)).map(name)
  const others = values
    .filter(({ param }) => param !== 'on' && !isEffectSetting(param))
    // Volumes first: what people know best.
    .sort((a, b) => Number(b.param === 'level') - Number(a.param === 'level'))
  // One more is said: "1 more" is no shorter.
  const said = others.length <= MOST + 1 ? others : others.slice(0, MOST)

  return [
    ...(muted.length > 0
      ? [t('automations:say.mute', { names: someNames(muted, context) })]
      : []),
    ...(opened.length > 0
      ? [t('automations:say.unmute', { names: someNames(opened, context) })]
      : []),
    ...said.map((one) => {
      const setting = settingName(one.param, t)
      return t(`automations:say.${setting ? 'setting' : 'level'}`, {
        name: name(one),
        setting,
        value: bold(settingValue(one.param, one.value, t)),
      })
    }),
    ...(effects.length > 0
      ? [
          t('automations:say.effects', {
            names: someNames([...new Set(effects)], context),
          }),
        ]
      : []),
    ...(others.length > said.length
      ? [
          t('automations:say.moreSettings', {
            count: others.length - said.length,
          }),
        ]
      : []),
  ]
}
