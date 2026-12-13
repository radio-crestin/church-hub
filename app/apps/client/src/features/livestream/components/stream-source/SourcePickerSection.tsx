import { Cable, Monitor, Radio, Video } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SettingsSection } from '~/features/settings/components/SettingsSection'
import { ConfirmModal } from '~/ui/modal'
import { RadioCard } from '~/ui/radio-card'
import { ObsStillOnChurchHubRow } from './ObsStillOnChurchHubRow'
import { SaveError } from './SaveError'
import { useObsRelaySetup, useStreamSourceConfig } from '../../hooks'
import type { StreamSource, StreamSourceConfig } from '../../types'

const SOURCES = [
  { source: 'obs-direct', icon: Monitor },
  { source: 'obs-relay', icon: Cable },
  { source: 'camera', icon: Video },
] as const satisfies readonly { source: StreamSource; icon: unknown }[]

interface SourcePickerSectionProps {
  config: StreamSourceConfig
  locked: boolean
}

/**
 * The three sources, as radio cards. Going back to "OBS → YouTube" after
 * Church Hub changed OBS's settings offers to put them back, and says so
 * for as long as OBS still streams to Church Hub.
 */
export function SourcePickerSection({
  config,
  locked,
}: SourcePickerSectionProps) {
  const { t } = useTranslation('livestream')
  const { update, updateError } = useStreamSourceConfig()
  const { setup, restore, error: obsError } = useObsRelaySetup(true)
  const [askRestore, setAskRestore] = useState(false)

  const choose = (source: StreamSource) =>
    update(
      { source },
      {
        onSuccess: () => {
          if (source === 'obs-direct' && setup?.connected && setup.canRestore)
            setAskRestore(true)
        },
      },
    )

  return (
    <SettingsSection
      title={t('sourceSettings.source.title')}
      description={t('sourceSettings.source.description')}
      icon={Radio}
      testId="stream-source-picker"
    >
      <div
        role="radiogroup"
        aria-label={t('sourceSettings.source.title')}
        className="grid grid-cols-1 gap-3 md:grid-cols-3"
      >
        {SOURCES.map(({ source, icon }) => (
          <RadioCard
            key={source}
            icon={icon}
            title={t(`sourceSettings.source.${source}.title`)}
            caption={t(`sourceSettings.source.${source}.caption`)}
            selected={config.source === source}
            disabled={locked}
            onSelect={() => choose(source)}
            testId={`stream-source-${source}`}
          />
        ))}
      </div>
      <SaveError error={updateError} />
      {config.source === 'obs-direct' && (
        <ObsStillOnChurchHubRow locked={locked} />
      )}
      {obsError && config.source === 'obs-direct' && (
        <p role="alert" className="mt-2 text-xs font-medium text-fg">
          {t('sourceSettings.relay.obs.failed', { error: obsError.message })}
        </p>
      )}
      <ConfirmModal
        isOpen={askRestore}
        title={t('sourceSettings.relay.restoreConfirm.title')}
        message={t('sourceSettings.relay.restoreConfirm.message')}
        confirmLabel={t('sourceSettings.relay.restoreConfirm.confirm')}
        cancelLabel={t('sourceSettings.cancel')}
        onConfirm={() => {
          restore()
          setAskRestore(false)
        }}
        onCancel={() => setAskRestore(false)}
        testId="restore-obs-on-switch-dialog"
      />
    </SettingsSection>
  )
}
