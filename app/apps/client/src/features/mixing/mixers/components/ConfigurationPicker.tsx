import { FileSliders } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ConfigurationList } from './ConfigurationList'
import { ConsoleSnapshotsRow } from './ConsoleSnapshotsRow'
import { Picker } from './Picker'
import { useOpenMixer } from '../hooks/useOpenMixer'
import { configurationName } from '../utils/configurationName'
import { mixerName } from '../virtual/utils/mixerName'

/** The configuration the open mixer is on, and the list to choose, add, rename or delete one. Nothing with no mixer. */
export function ConfigurationPicker() {
  const { t } = useTranslation('mixing')
  const { mixer } = useOpenMixer()
  const current = mixer?.configurations.find(
    (c) => c.id === mixer.activeConfigId,
  )
  if (!mixer || !current) return null
  const name = configurationName(current, t)
  const isEdited = mixer.editedSince > 0

  return (
    <Picker
      label={t('mixers.configurationLabel', { name })}
      listLabel={t('mixers.configurationsOf', {
        name: mixerName(mixer, t),
      })}
      testId="mixer-configuration"
      listTestId="mixer-configurations"
      list={(close) => (
        <>
          <ConfigurationList mixer={mixer} onSwitched={close} />
          <ConsoleSnapshotsRow onOpened={close} />
        </>
      )}
    >
      <FileSliders
        aria-hidden="true"
        strokeWidth={1.5}
        // On the narrowest tablet Undo and Redo need its room.
        className="h-4 w-4 shrink-0 md:max-[50rem]:hidden"
      />
      {/* Its room goes to the bar's buttons first. */}
      <span className="shrink-0 text-fg-hint max-[90rem]:hidden">
        {t('mixers.configuration')}
      </span>
      <span
        data-testid="mixer-configuration-name"
        className="max-w-48 min-w-0 truncate max-[90rem]:max-w-32"
      >
        {name}
        {isEdited && (
          <span className="text-fg-hint"> · {t('mixers.edited')}</span>
        )}
      </span>
    </Picker>
  )
}
