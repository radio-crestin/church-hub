import { AppWindow, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useScreens } from '~/features/presentation/hooks/useScreens'
import { Button } from '~/ui/button/Button'
import { ShareScreenPanel } from './ShareScreenPanel'
import { openShareWindow } from '../utils/openShareWindow'

interface ShareScreenModalProps {
  /** The screen it opens on; the operator may pick another in it. */
  screenId: number
  onClose: () => void
}

/** The share panel in a dialog, which it can leave for a window of its own. */
export function ShareScreenModal({
  screenId: initialScreenId,
  onClose,
}: ShareScreenModalProps) {
  const { t } = useTranslation('settings')
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [screenId, setScreenId] = useState(initialScreenId)
  const { data: screens = [] } = useScreens()
  const screenName = screens.find((screen) => screen.id === screenId)?.name

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  const popOut = () => {
    void openShareWindow(
      screenId,
      t('sections.screens.share.title', { name: screenName ?? '' }),
    )
    onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      data-testid="share-screen-modal"
      aria-labelledby={titleId}
      className="fixed inset-0 m-auto p-0 rounded-xl border border-line shadow-popover backdrop:bg-black/50 bg-panel w-[calc(100%-2rem)] max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto"
      onClose={onClose}
    >
      <ShareScreenPanel
        screenId={screenId}
        onScreenChange={setScreenId}
        titleId={titleId}
        actions={
          <>
            <Button
              variant="ghost"
              size="icon"
              onClick={popOut}
              aria-label={t('sections.screens.share.popOut')}
              title={t('sections.screens.share.popOut')}
              data-testid="share-screen-pop-out"
            >
              <AppWindow size={16} strokeWidth={1.5} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label={t('common:buttons.close')}
              title={t('common:buttons.close')}
            >
              <X size={16} strokeWidth={1.5} />
            </Button>
          </>
        }
      />
    </dialog>
  )
}
