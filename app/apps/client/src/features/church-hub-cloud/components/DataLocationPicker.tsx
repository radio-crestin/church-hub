import { Cloud, HardDrive } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { DataLocationOption } from './DataLocationOption'
import type { CloudSetup } from '../cloudSetup'

interface DataLocationPickerProps {
  setup: CloudSetup
  /** The Google account this PC is signed in to Church Hub Cloud with. */
  email: string | null
  signingIn: boolean
  disabled: boolean
  onChooseCloud: () => void
  onChooseLocal: () => void
}

/**
 * Where the church's data lives: only on this computer, or in Church Hub
 * Cloud. It shows the real state, a half-done setup included, and choosing
 * the other one signs in, or out.
 */
export function DataLocationPicker({
  setup,
  email,
  signingIn,
  disabled,
  onChooseCloud,
  onChooseLocal,
}: DataLocationPickerProps) {
  const { t } = useTranslation('settings')
  const inCloud = setup !== 'local'
  const cloudCaption =
    setup === 'complete' && email
      ? t('sections.cloudSync.owner.signedInAs', { email })
      : t(`sections.churchHubCloud.picker.cloud.${setup}`)

  return (
    <div>
      <h3 id="data-location-label" className="text-sm font-medium text-fg">
        {t('sections.churchHubCloud.picker.label')}
      </h3>
      <div
        role="radiogroup"
        aria-labelledby="data-location-label"
        className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2"
        data-testid="data-location"
        data-setup={setup}
      >
        <DataLocationOption
          icon={HardDrive}
          title={t('sections.churchHubCloud.picker.local.title')}
          caption={t('sections.churchHubCloud.picker.local.caption')}
          selected={!inCloud}
          disabled={disabled}
          onSelect={onChooseLocal}
          testId="data-location-local"
        />
        <DataLocationOption
          icon={Cloud}
          title={t('sections.churchHubCloud.title')}
          caption={cloudCaption}
          selected={inCloud}
          busy={signingIn}
          disabled={disabled}
          onSelect={onChooseCloud}
          testId="data-location-cloud"
        />
      </div>
    </div>
  )
}
