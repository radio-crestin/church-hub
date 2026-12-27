import type { TFunction } from 'i18next'

import type { BroadcastChangeText } from '../../broadcast/utils/broadcastChangeText'
import type { MixerSettingTarget, MixParamValue } from '../../types'

/** A saved configuration of a mixer: "not there → saved", "Sunday → Easter", "there → deleted", or saved over. */
function configurationChangeText(
  before: MixParamValue | null,
  after: MixParamValue | null,
  t: TFunction,
): BroadcastChangeText {
  const nameOf = (value: MixParamValue | null) =>
    value ? (JSON.parse(String(value)) as { name: string }).name : null
  const [was, is] = [nameOf(before), nameOf(after)]
  const text = (key: string) => t(`mixing:mixers.changes.${key}`)
  const param = t('mixing:mixers.changes.configuration', { name: is ?? was })
  if (was === null)
    return { param, before: text('notThere'), after: text('saved') }
  if (is === null)
    return { param, before: text('there'), after: text('deleted') }
  return was === is
    ? {
        param,
        before: t('mixing:broadcast.changes.earlier'),
        after: t('mixing:broadcast.changes.new'),
      }
    : { param, before: was, after: is }
}

/** One of a mixer's own settings as Changes shows it: "not there → added", "Youth → Youth room", "192.168.1.5 → …". */
export function mixerChangeText(
  target: MixerSettingTarget,
  param: string,
  before: MixParamValue | null,
  after: MixParamValue | null,
  t: TFunction,
): BroadcastChangeText {
  const text = (key: string) => t(`mixing:mixers.changes.${key}`)
  if (param.startsWith('configuration/')) {
    return configurationChangeText(before, after, t)
  }
  const said = { param: text(`param.${param}`) }
  if (param === 'saved') {
    return after === ''
      ? { ...said, before: text('there'), after: text('removed') }
      : { ...said, before: text('notThere'), after: text('added') }
  }
  if (param === 'name') {
    const name = (value: MixParamValue | null) =>
      value ||
      t(
        target.mixer === 'virtual'
          ? 'mixing:mixers.virtual'
          : 'mixing:mixers.console',
      )
    return { ...said, before: String(name(before)), after: String(name(after)) }
  }
  if (param === 'address') {
    const host = (value: MixParamValue | null) =>
      value
        ? (JSON.parse(String(value)) as { host: string }).host
        : t('mixing:changes.unknown')
    return { ...said, before: host(before), after: host(after) }
  }
  return {
    ...said,
    before: t('mixing:broadcast.changes.earlier'),
    after: t('mixing:broadcast.changes.new'),
  }
}
