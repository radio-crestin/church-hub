import { useTranslation } from 'react-i18next'

import { CountdownDialog } from './CountdownDialog'
import { useCountdownControls } from '../hooks/useCountdownControls'
import {
  keepLastSettings,
  readLastSettings,
} from '../utils/lastCountdownSettings'

/** Sets a countdown and shows it on its own; opens as it was shown last. */
export function ShowCountdownDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('countdown')
  const { show } = useCountdownControls()

  return (
    <CountdownDialog
      of="screens"
      initial={readLastSettings()}
      addLabel={t('live.show')}
      isSaving={show.isPending}
      onSave={(config) =>
        show.mutate(config, {
          onSuccess: () => {
            keepLastSettings(config)
            onClose()
          },
        })
      }
      onClose={onClose}
    />
  )
}
