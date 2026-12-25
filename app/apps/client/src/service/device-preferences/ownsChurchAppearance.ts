import { isWebApp } from '~/config'
import { pageChurch } from '~/features/public-app/service/pageChurch'
import type { CurrentUser } from '~/features/users/types'

/** Which appearance preference is asked about. */
export type AppearanceKind = 'language' | 'theme'

/**
 * Whether this user's language or theme is the church computer's (read and
 * saved in its settings): the computer itself, or someone who may read and
 * change its appearance settings there. Everyone else (a phone's member, a
 * guest) keeps their own on their device. On the web app and on a phone joined
 * by an invite the theme is always the device's own, whoever signs in: it
 * follows the device until changed, and stays with the church computer off.
 */
export function ownsChurchAppearance(
  user: Pick<CurrentUser, 'isApp' | 'permissions'> | null,
  kind: AppearanceKind,
): boolean {
  const ownTheme = isWebApp || pageChurch() !== null
  if (!user || (kind === 'theme' && ownTheme)) return false
  if (user.isApp) return true
  const can = (permission: string) =>
    user.permissions.some((held) => held === permission)
  return (
    can('settings.view') &&
    (can('settings.edit') || can('settings.edit_appearance'))
  )
}
