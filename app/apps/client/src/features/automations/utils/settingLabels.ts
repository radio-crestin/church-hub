import type { SentenceContext } from './sentenceContext'
import { settingLabel } from './settingLabel'
import { someNames } from './someNames'
import type { SettingRef } from '../types'

/** Which settings, each named once: "Choir, Lead Vox and Choir · Gate threshold". */
export const settingLabels = (
  settings: SettingRef[],
  context: SentenceContext,
) =>
  someNames(
    [...new Set(settings.map((setting) => settingLabel(setting, context)))],
    context,
  )
