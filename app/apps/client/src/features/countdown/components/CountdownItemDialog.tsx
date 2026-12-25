import { Timer } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ItemDialog } from '~/features/schedules/media-items/ItemDialog'
import { CountdownFields } from './CountdownFields'
import type { CountdownConfig } from '../types'
import { fromDraft, toDraft } from '../utils/countdownDraft'

interface CountdownItemDialogProps {
  /** The item's settings when editing one. */
  initial?: CountdownConfig | null
  isSaving: boolean
  onSave: (config: CountdownConfig) => void
  onClose: () => void
}

/** The settings of a presentation's countdown. */
export function CountdownItemDialog({
  initial,
  isSaving,
  onSave,
  onClose,
}: CountdownItemDialogProps) {
  const { t } = useTranslation('countdown')
  const [draft, setDraft] = useState(() =>
    toDraft(initial, {
      title: t('words.default'),
      message: t('message.default'),
    }),
  )
  const config = fromDraft(draft)

  return (
    <ItemDialog
      wide
      title={t('title')}
      icon={<Timer size={16} strokeWidth={1.5} className="text-fg-label" />}
      testId="countdown-item-dialog"
      canSave={config !== null}
      isSaving={isSaving}
      onSave={() => config && onSave(config)}
      onClose={onClose}
      {...(!initial && {
        saveLabel: t('add'),
        saveIcon: <Timer size={16} strokeWidth={1.5} />,
      })}
    >
      <CountdownFields draft={draft} onChange={setDraft} inPresentation />
    </ItemDialog>
  )
}
