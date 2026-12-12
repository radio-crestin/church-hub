import { Cast } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePreviewScreen } from '~/features/presentation/hooks/usePreviewScreen'
import { Button } from '~/ui/button/Button'
import { useHasPermission } from '~/ui/PermissionGate'
import { ShareScreenModal } from './ShareScreenModal'

/**
 * Control Room's "Share": a screen watched live by anyone with the link,
 * the one its preview mirrors unless the operator picks another (named apart
 * from "Project my screen", which puts this computer's screen on the
 * projector). Only for who manages the screens.
 */
export function ShareLiveButton() {
  const { t } = useTranslation('settings')
  const canShare = useHasPermission('displays.edit')
  const { previewScreen } = usePreviewScreen()
  const [open, setOpen] = useState(false)
  if (!canShare || !previewScreen) return null

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label={t('sections.screens.share.controlRoomAction')}
        data-testid="control-room-share-live"
        className="gap-2"
      >
        <Cast size={16} strokeWidth={1.5} />
        <span className="hidden sm:inline">
          {t('sections.screens.share.controlRoomAction')}
        </span>
      </Button>
      {open && (
        <ShareScreenModal
          screenId={previewScreen.id}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
