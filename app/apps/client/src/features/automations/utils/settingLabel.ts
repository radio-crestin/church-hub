import { targetLabel } from '~/features/mixing/utils/targetLabel'
import type { SentenceContext } from './sentenceContext'
import { settingName } from './settingName'
import type { SettingRef } from '../types'

/** A setting on its own: "Choir", "Choir · Gate threshold". */
export function settingLabel(
  { target, ...setting }: SettingRef,
  { mix, t }: SentenceContext,
): string {
  const name = settingName(setting, t)
  const of = targetLabel(target, mix, t)
  return name ? `${of} · ${name}` : of
}
