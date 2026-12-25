import { Loader2, MonitorPlay, Share2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ShareDialog } from '~/features/shared-links'
import { useShareKinds } from '~/features/shared-links/hooks/useShareKinds'
import { ActionMenu, type ActionMenuItem } from '~/ui/menu'
import { useCanPresent } from '../hooks/useCanPresent'
import { ScreenShareButton, useScreenShare } from '../screen-share'
import { ScreenShareSourcePicker } from '../screen-share/components/ScreenShareSourcePicker'

/**
 * The Control Room's Share and "Project my screen", under ⋯ in a phone's top
 * bar. While a screen is projected, its red Stop stands beside the menu.
 */
export function ControlRoomPhoneMenu() {
  const { t } = useTranslation(['presentation', 'common', 'settings'])
  const mayShare = useShareKinds().length > 0
  const canPresent = useCanPresent()
  const { isLive, isSharingHere, isStarting, requestStart } = useScreenShare()
  const [isShareOpen, setIsShareOpen] = useState(false)
  const isProjecting = isLive || isSharingHere

  const items: ActionMenuItem[] = [
    ...(mayShare
      ? [
          {
            id: 'share',
            label: t('settings:sections.sharing.action'),
            icon: <Share2 strokeWidth={1.5} />,
            onSelect: () => setIsShareOpen(true),
            testId: 'control-room-share-live',
          },
        ]
      : []),
    ...(canPresent && !isProjecting
      ? [
          {
            id: 'project-my-screen',
            label: t('controlRoom.screenShare.start'),
            icon: isStarting ? (
              <Loader2 strokeWidth={1.5} className="animate-spin" />
            ) : (
              <MonitorPlay strokeWidth={1.5} />
            ),
            onSelect: requestStart,
            disabled: isStarting,
            testId: 'control-room-project-screen',
          },
        ]
      : []),
  ]

  return (
    <>
      <ActionMenu
        items={items}
        label={t('common:actionsMenu.trigger')}
        testId="control-room-actions-menu"
      />
      {isShareOpen && <ShareDialog onClose={() => setIsShareOpen(false)} />}
      {canPresent &&
        (isProjecting ? <ScreenShareButton /> : <ScreenShareSourcePicker />)}
    </>
  )
}
