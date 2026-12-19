import { getCurrentUser } from '~/features/users/service'
import type { CurrentUser } from '~/features/users/types'
import {
  type AppearanceKind,
  ownsChurchAppearance,
} from './ownsChurchAppearance'

let asking: Promise<CurrentUser | null> | null = null

/** The signed-in user, asked once for callers that ask together. */
function signedInUser(): Promise<CurrentUser | null> {
  asking ??= getCurrentUser()
    .catch(() => null)
    .finally(() => {
      asking = null
    })
  return asking
}

/**
 * Whether the signed-in user's language or theme is the church computer's
 * (the theme and the language load at once, so they share one question).
 * Not signed in or unreachable: this device's own.
 */
export async function churchOwnsAppearance(
  kind: AppearanceKind,
): Promise<boolean> {
  return ownsChurchAppearance(await signedInUser(), kind)
}
