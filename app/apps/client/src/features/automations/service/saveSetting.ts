import {
  type PresentationWhat,
  savePresentationAutomation,
} from './savePresentationAutomation'
import { type SceneWhat, saveSceneAutomation } from './saveSceneAutomation'
import { switchAutomation } from './switchAutomation'
import { settingKey } from '../utils/settingKey'

/** What the short forms make: everything but a mixer's automations. */
export type SettingWhat = PresentationWhat | SceneWhat

/**
 * Saves an automation that is a setting of Church Hub, on or off. One saved
 * as off is switched off first: it never runs in between.
 */
export async function saveSetting(what: SettingWhat, enabled: boolean) {
  const key = settingKey(what)
  if (!enabled) await switchAutomation(key, false)
  if ('scheduleId' in what) await savePresentationAutomation(what)
  else await saveSceneAutomation(what)
  if (enabled) await switchAutomation(key, true)
}
