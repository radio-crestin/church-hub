import type { TFunction } from 'i18next'

import { consoleSections, isInSection } from './consoleSections'
import { settingItem } from './settingItem'
import { settingLabel } from './settingLabel'
import { settingSection } from './settingSection'
import type { ConsoleKind, MixParam } from '../types'

/** Where a console setting sits: "DCA 1", "Effect 2", "Routing". */
function consolePlace(value: MixParam, kind: ConsoleKind, t: TFunction) {
  const section = consoleSections(kind).find((one) =>
    isInSection(one, value.param),
  )
  if (!section) return null
  const item = settingItem(value)
  if (item?.kind === 'item') {
    return t(`mixing:inspector.console.item.${section.title}`, {
      number: item.number,
      defaultValue: t(`mixing:inspector.console.${section.title}`, {
        number: section.number,
      }),
    })
  }
  return t(`mixing:inspector.console.${section.title}`, {
    number: section.number,
  })
}

/** A changed setting named so it stands alone in a list: "EQ · Band 1 · Gain", "DCA 2 · Fader", "Mute". */
export function changeLabel(
  value: MixParam,
  kind: ConsoleKind,
  t: TFunction,
): string {
  const name = settingLabel(value, undefined, t)
  if (value.target.kind === 'console') {
    return [consolePlace(value, kind, t), name].filter(Boolean).join(' · ')
  }
  const section = settingSection(value)
  const item = settingItem(value)
  return [
    section !== 'level' && section !== 'sends'
      ? t(`mixing:inspector.sections.${section}`)
      : null,
    item?.kind === 'band'
      ? t('mixing:inspector.band', { number: item.number })
      : null,
    name,
  ]
    .filter(Boolean)
    .join(' · ')
}
