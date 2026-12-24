import { ListFilter, VolumeX } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { BarIconButton } from './BarIconButton'
import { usePersistedStore } from '../../hooks/usePersistedStore'
import { BAR_SECTIONS, barSectionsSetting } from '../../utils/mixingSettings'

const ICONS = { muteGroups: VolumeX, spill: ListFilter }

/** Show or hide the Mixer view's mute groups and Spill buttons in the bar, beside the panes' toggles. */
export function BarSectionToggles() {
  const { t } = useTranslation('mixing')
  const [shown, setShown] = usePersistedStore(barSectionsSetting)
  return (
    <>
      {BAR_SECTIONS.map((section) => {
        const Icon = ICONS[section]
        return (
          <BarIconButton
            key={section}
            label={t(`mixer.${section}.label`)}
            pressed={shown[section]}
            onClick={() => setShown({ ...shown, [section]: !shown[section] })}
            testId={`mixing-bar-toggle-${section}`}
          >
            <Icon aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          </BarIconButton>
        )
      })}
    </>
  )
}
