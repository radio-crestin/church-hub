import { appHomeOf } from './appHome'
import { bindOpenedDevice, type OpenedDevice } from './bindOpenedDevice'
import { activateChurch, saveChurchBinding } from './churchBinding'
import { memberRequest } from './memberRequest'

/** What founding a church on the web asks for. */
export interface NewChurch {
  name: string
  city: string
  /** ISO 3166-1 alpha-2. */
  country: string
  /** The founder's name in the church (its super admin user). */
  userName: string
}

/**
 * Founds a church with the signed-in Google account as its owner, and runs
 * Church Hub in this browser as its super admin: the church's server in
 * the browser, synced through the cloud, starting like a new PC. A PC
 * signed in with the same account later recovers it (Settings › Cloud).
 */
export async function foundWebChurch(church: NewChurch): Promise<void> {
  const device = await memberRequest<OpenedDevice & { slug: string }>(
    '/churches',
    'POST',
    church,
  )
  const binding = {
    ...(await bindOpenedDevice(device)),
    churchName: church.name,
    slug: device.slug,
    founded: true,
  }
  saveChurchBinding(binding)
  activateChurch(binding.churchId)
  window.location.replace(appHomeOf(binding))
}
