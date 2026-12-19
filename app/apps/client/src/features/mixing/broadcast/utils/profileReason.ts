import type { TFunction } from 'i18next'

import type { BroadcastStatus } from '../types'

/** Why the profile on now is on: an OBS scene, what the mix hears, a person's choice, or nothing at all. */
export function profileReason(status: BroadcastStatus, t: TFunction): string {
  const profile = status.profile
  switch (profile?.by) {
    case 'scene':
      return t('broadcast.profile.byScene', { scene: profile.scene ?? '' })
    case 'mode':
      return t('broadcast.profile.byMode', {
        mode: t(`broadcast.content.${status.content?.mode ?? 'quiet'}`),
      })
    case 'manual':
      return t('broadcast.profile.manual')
    default:
      return t('broadcast.profile.auto')
  }
}
