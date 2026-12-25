import { Link2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { JoinedDevice } from '~/features/phone-join/service/joinedDevice'
import { nameOfJoinedChurch } from '~/features/phone-join/service/nameOfJoinedChurch'

/** In place of the computer's address, on a phone an invite connected. */
export function JoinedByInviteLine({ device }: { device: JoinedDevice }) {
  const { t } = useTranslation('settings')
  const church = nameOfJoinedChurch(device)
  return (
    <p
      data-testid="joined-by-invite"
      className="flex items-center gap-2 text-sm text-fg-body"
    >
      <Link2 strokeWidth={1.5} className="h-4 w-4 shrink-0 text-fg-label" />
      {church
        ? t('sections.apiUrl.joinedByInvite', { church })
        : t('sections.apiUrl.joinedByInviteUnnamed')}
    </p>
  )
}
