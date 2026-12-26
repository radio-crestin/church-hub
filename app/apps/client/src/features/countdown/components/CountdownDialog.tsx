import { Timer } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { serverNow } from '~/features/presentation/socket/serverClock'
import { ItemDialog } from '~/features/schedules/media-items/ItemDialog'
import { CountdownFields } from './CountdownFields'
import { goalMoment } from '../../../../../server/src/service/countdown/goalMoment'
import type { CountdownConfig } from '../types'
import { fromDraft, toDraft } from '../utils/countdownDraft'

interface CountdownDialogProps {
  /**
   * What is set: an item of a presentation; a countdown on the screens now, on
   * its own; or a presentation's one on the screens now, for this time only.
   */
  of: 'item' | 'screens' | 'itemOnScreens'
  /** The settings it opens with; a new one's when not given. */
  initial?: CountdownConfig | null
  /** What saving does, for one that is new; Save when not given. */
  addLabel?: string
  isSaving: boolean
  onSave: (config: CountdownConfig) => void
  onClose: () => void
}

/** A countdown's settings, with a preview of how the screens will show it. */
export function CountdownDialog({
  of,
  initial,
  addLabel,
  isSaving,
  onSave,
  onClose,
}: CountdownDialogProps) {
  const { t } = useTranslation('countdown')
  const [draft, setDraft] = useState(() =>
    toDraft(initial, {
      title: t('words.default'),
      message: t('message.default'),
    }),
  )
  const config = fromDraft(draft)
  // An item waits for its day; one shown now would be over at once.
  const hasPassed =
    of !== 'item' &&
    config?.until === 'time' &&
    goalMoment(config, serverNow()) <= serverNow()

  return (
    <ItemDialog
      wide
      title={t('title')}
      icon={<Timer size={16} strokeWidth={1.5} className="text-fg-label" />}
      testId="countdown-dialog"
      canSave={config !== null}
      isSaving={isSaving}
      onSave={() => config && onSave(config)}
      onClose={onClose}
      {...(addLabel && {
        saveLabel: addLabel,
        saveIcon: <Timer size={16} strokeWidth={1.5} />,
      })}
    >
      {of === 'itemOnScreens' && (
        <p className="text-sm text-fg-label">{t('live.onlyNow')}</p>
      )}
      <CountdownFields
        draft={draft}
        onChange={setDraft}
        canChooseDisplay={of === 'item'}
        // On its own there is no next slide to go on to.
        canContinue={of !== 'screens'}
        timeWarning={
          hasPassed ? t('time.passed', { time: config.time }) : undefined
        }
      />
    </ItemDialog>
  )
}
