import { Globe, Loader2, MonitorPlay, Share2, Timer } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { hasPcTools } from '~/features/app-runtime'
import { ShowCountdownDialog } from '~/features/countdown/components/ShowCountdownDialog'
import { useCanShowCountdown } from '~/features/countdown/hooks/useCanShowCountdown'
import { ShareDialog } from '~/features/shared-links'
import { useShareKinds } from '~/features/shared-links/hooks/useShareKinds'
import { ActionMenu, type ActionMenuItem } from '~/ui/menu'
import { useCanPresent } from '../hooks/useCanPresent'
import { ScreenShareButton, useScreenShare } from '../screen-share'
import { ScreenShareSourcePicker } from '../screen-share/components/ScreenShareSourcePicker'
import { useQuickWebPage } from '../web-page'

/**
 * The Control Room's countdown, Share, web page and "Project my screen", under ⋯ in a
 * phone's top bar. While a screen is projected, its red Stop stands beside the menu.
 */
export function ControlRoomPhoneMenu() {
  const { t } = useTranslation([
    'presentation',
    'common',
    'settings',
    'countdown',
  ])
  const canShowCountdown = useCanShowCountdown()
  const mayShare = useShareKinds().length > 0 && hasPcTools()
  const canProject = useCanPresent() && hasPcTools()
  const quickPage = useQuickWebPage()
  const { isLive, isSharingHere, isStarting, requestStart } = useScreenShare()
  const [isCountdownOpen, setIsCountdownOpen] = useState(false)
  const [isShareOpen, setIsShareOpen] = useState(false)
  const isProjecting = isLive || isSharingHere

  const items: ActionMenuItem[] = [
    ...(canShowCountdown
      ? [
          {
            id: 'countdown',
            label: t('countdown:title'),
            icon: <Timer strokeWidth={1.5} />,
            onSelect: () => setIsCountdownOpen(true),
            testId: 'control-room-countdown',
          },
        ]
      : []),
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
    ...(quickPage
      ? [
          {
            id: 'web-page',
            label: quickPage.waitingTitle ?? t('webPage.openNew'),
            icon: quickPage.isOpening ? (
              <Loader2 strokeWidth={1.5} className="animate-spin" />
            ) : (
              <Globe strokeWidth={1.5} />
            ),
            onSelect: quickPage.open,
            disabled: quickPage.isOpening,
            testId: 'control-room-web-page',
          },
        ]
      : []),
    ...(canProject && !isProjecting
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
      {isCountdownOpen && (
        <ShowCountdownDialog onClose={() => setIsCountdownOpen(false)} />
      )}
      {canProject &&
        (isProjecting ? <ScreenShareButton /> : <ScreenShareSourcePicker />)}
    </>
  )
}
