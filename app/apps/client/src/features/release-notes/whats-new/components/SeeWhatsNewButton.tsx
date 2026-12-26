import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '~/ui/button'
import { WhatsNewWindow } from './WhatsNewWindow'
import { useWhatsNew } from '../hooks/useWhatsNew'

/** Opens a version's "What's new" again; nothing for a version without it. */
export function SeeWhatsNewButton({ version }: { version?: string }) {
  const { t } = useTranslation('releaseNotes')
  const [isOpen, setIsOpen] = useState(false)
  const { whatsNew } = useWhatsNew(version)
  if (!whatsNew) return null

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setIsOpen(true)}
        data-testid="see-whats-new"
      >
        <Sparkles size={16} strokeWidth={1.5} aria-hidden />
        {t('whatsNew.reopen')}
      </Button>
      {isOpen && (
        <WhatsNewWindow whatsNew={whatsNew} onClose={() => setIsOpen(false)} />
      )}
    </>
  )
}
