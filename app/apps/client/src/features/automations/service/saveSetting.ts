import { fetchAutomations } from './fetchAutomations'
import {
  type PresentationWhat,
  savePresentationAutomation,
} from './savePresentationAutomation'
import { type SceneWhat, saveSceneAutomation } from './saveSceneAutomation'
import { switchAutomation } from './switchAutomation'
import { isSameSetting } from '../draft/isSameSetting'

/** What the short forms make: everything but a mixer's automations. */
export type SettingWhat = PresentationWhat | SceneWhat

/** Saves an automation that is a setting of Church Hub, then turns it on or off. */
export async function saveSetting(what: SettingWhat, enabled: boolean) {
  if ('scheduleId' in what) await savePresentationAutomation(what)
  else await saveSceneAutomation(what)
  const { items } = await fetchAutomations()
  const saved = items.find((item) => isSameSetting(item.what, what))
  if (saved && saved.enabled !== enabled) {
    await switchAutomation(saved.key, enabled)
  }
}
