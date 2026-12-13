import { useNavigate } from '@tanstack/react-router'
import { AppWindow, X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { ShareFlow } from './ShareFlow'
import type { ShareStart } from '../types'
import { openShareWindow } from '../utils/openShareWindow'

interface ShareDialogProps {
  start?: ShareStart
  onClose: () => void
}

/** "Share" in a dialog, which it can leave for a window of its own. */
export function ShareDialog({ start = {}, onClose }: ShareDialogProps) {
  const { t } = useTranslation('settings')
  const navigate = useNavigate()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    dialogRef.current?.showModal()
  }, [])

  const popOut = (now: ShareStart) => {
    void openShareWindow(now, t('sections.sharing.title'))
    onClose()
  }

  const showAllLinks = () => {
    onClose()
    void navigate({ to: '/settings/shared-links' })
  }

  return (
    <dialog
      ref={dialogRef}
      data-testid="share-dialog"
      aria-labelledby={titleId}
      className="fixed inset-0 m-auto p-0 rounded-xl border border-line shadow-popover backdrop:bg-black/50 bg-panel w-[calc(100%-2rem)] max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto"
      // React passes the close of a dialog opened from here (Add user) on
      // to this one: only this one's own close counts.
      onClose={(event) => event.target === event.currentTarget && onClose()}
    >
      <ShareFlow
        start={start}
        titleId={titleId}
        onShowAllLinks={showAllLinks}
        onDone={onClose}
        renderActions={(now) => (
          <>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => popOut(now)}
              aria-label={t('sections.sharing.popOut')}
              title={t('sections.sharing.popOut')}
              data-testid="share-pop-out"
              className="max-sm:hidden"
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
        )}
      />
    </dialog>
  )
}
