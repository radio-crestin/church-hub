import { Share2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button/Button'
import { PHONE_BAR_LABEL } from '~/ui/layout/phone-bar-label'
import { ShareDialog } from './ShareDialog'
import { useShareKinds } from '../hooks/useShareKinds'
import type { ShareStart } from '../types'

interface ShareButtonProps {
  /** Where the dialog opens; none: what to share, the preview's screen. */
  start?: ShareStart
  testId: string
}

/**
 * "Share" (RO "Invită"): a screen watched live by anyone with the link
 * (the one the preview mirrors, unless the operator picks another), or
 * access to the app as one of the users. In the Control Room, and in the
 * chat, where it opens on access as the worship team. Named apart from
 * "Project my screen", which puts this computer's screen on the projector.
 * Shown only to whoever may share what it opens on.
 */
export function ShareButton({ start = {}, testId }: ShareButtonProps) {
  const { t } = useTranslation('settings')
  const kinds = useShareKinds()
  const [open, setOpen] = useState(false)
  const mayShare = start.kind ? kinds.includes(start.kind) : kinds.length > 0
  if (!mayShare) return null

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
        aria-label={t('sections.sharing.action')}
        data-testid={testId}
        className="gap-2"
      >
        <Share2 size={16} strokeWidth={1.5} />
        <span className={PHONE_BAR_LABEL}>{t('sections.sharing.action')}</span>
      </Button>
      {open && <ShareDialog start={start} onClose={() => setOpen(false)} />}
    </>
  )
}
