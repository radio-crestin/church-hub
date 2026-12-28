import { StickyNote } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CountedButton } from './CountedButton'
import { StripNotes } from '../../agents/components/notes/StripNotes'
import { useStripNotes } from '../../agents/hooks/useStripNotes'
import { HostFxDialog } from '../../hostfx/components/HostFxDialog'

interface StripNotesButtonProps {
  /** The strip's key (`channel:3`). */
  stripKey: string
  name: string
}

/** The strip's sound notes behind a button with how many there are; they open in a dialog. */
export function StripNotesButton({ stripKey, name }: StripNotesButtonProps) {
  const { t } = useTranslation('mixing')
  const [isOpen, setIsOpen] = useState(false)
  const count = useStripNotes(stripKey).length
  const title = t('agents.notes.title')
  return (
    <>
      <CountedButton
        icon={StickyNote}
        label={title}
        count={count}
        onClick={() => setIsOpen(true)}
        testId="mixing-detail-notes"
      />
      {isOpen && (
        <HostFxDialog
          title={`${title} · ${name}`}
          onClose={() => setIsOpen(false)}
          testId="mixing-notes-dialog"
        >
          <StripNotes stripKey={stripKey} name={name} />
        </HostFxDialog>
      )}
    </>
  )
}
