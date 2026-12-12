import { Share2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { usePreviewScreen } from '~/features/presentation/hooks/usePreviewScreen'
import { Button } from '~/ui/button/Button'
import { ShareDialog } from './ShareDialog'
import { useShareKinds } from '../hooks/useShareKinds'

/**
 * Control Room's "Share": a screen watched live by anyone with the link
 * (the one its preview mirrors, unless the operator picks another), or
 * access to the app as one of the users. Named apart from "Project my
 * screen", which puts this computer's screen on the projector.
 */
export function ShareButton() {
  const { t } = useTranslation('settings')
  const kinds = useShareKinds()
  const { previewScreen } = usePreviewScreen()
  const [open, setOpen] = useState(false)
  if (kinds.length === 0) return null

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label={t('sections.sharing.action')}
        data-testid="control-room-share-live"
        className="gap-2"
      >
        <Share2 size={16} strokeWidth={1.5} />
        <span className="hidden sm:inline">{t('sections.sharing.action')}</span>
      </Button>
      {open && (
        <ShareDialog
          start={{ screenId: previewScreen?.id }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
