import type { CloudIdentity } from './cloudIdentityStore'

/** The address the service last answered this process with, for its church. */
let heard: { churchId: string; slug: string } | null = null

/** Keeps the church's address the service answered with (PUT …/pc-room). */
export function hearChurchAddress(churchId: string, slug: unknown): void {
  if (typeof slug === 'string' && slug) heard = { churchId, slug }
}

/**
 * The church's address on the web app, for the links this PC makes: the
 * slug it was named with, else the one the service gave it (from the PC's
 * name, unlisted) once heard; null when not connected or not heard yet.
 */
export function churchAddress(identity: CloudIdentity | null): string | null {
  if (!identity) return null
  if (identity.churchSlug) return identity.churchSlug
  return heard?.churchId === identity.churchId ? heard.slug : null
}
