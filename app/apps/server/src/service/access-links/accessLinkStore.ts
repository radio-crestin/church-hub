import { ACCESS_LINKS_KEY } from './constants'
import type { AccessLink } from './types'
import { removeSignInsOfLinks } from '../device-sign-ins/deviceSignIns'
import { readServerSecret, upsertServerSecret } from '../server-secrets'

/** The access links, from their server secret: this PC only, never synced. */
export function readAccessLinks(): AccessLink[] {
  const value = readServerSecret(ACCESS_LINKS_KEY)
  return value ? (JSON.parse(value) as AccessLink[]) : []
}

export function addAccessLink(link: AccessLink): void {
  upsertServerSecret(
    ACCESS_LINKS_KEY,
    JSON.stringify([...readAccessLinks(), link]),
  )
}

/** Deletes links, and signs out the devices that came by one. */
export function removeAccessLinks(ids: string[]): void {
  if (ids.length === 0) return
  removeSignInsOfLinks(ids)
  const kept = readAccessLinks().filter((link) => !ids.includes(link.id))
  upsertServerSecret(ACCESS_LINKS_KEY, JSON.stringify(kept))
}
