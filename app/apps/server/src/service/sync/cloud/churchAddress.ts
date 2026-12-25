import type { CloudIdentity } from './cloudIdentityStore'

/**
 * The church's address on the web app, for the links this PC makes: the
 * slug it was named with, else the one the service gave it (from the PC's
 * name, unlisted; publishPcRoom); null when not connected or not heard yet.
 */
export const churchAddress = (identity: CloudIdentity | null): string | null =>
  identity?.churchSlug ?? identity?.churchAddress ?? null
