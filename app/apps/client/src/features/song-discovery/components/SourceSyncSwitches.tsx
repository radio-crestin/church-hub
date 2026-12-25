import { useTranslation } from 'react-i18next'

import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useSongSources } from '../hooks/useSongSources'
import { useSongUpdates } from '../hooks/useSongUpdates'

/** Which sources the song sync checks: every one, until turned off here. */
export function SourceSyncSwitches() {
  const { t } = useTranslation('songDiscovery')
  const { data: sources = [] } = useSongSources()
  const { state, isSourceOn, setSourceOn } = useSongUpdates()
  if (sources.length === 0) return null

  return (
    <fieldset>
      <legend className="text-sm font-medium text-fg-body">
        {t('settings.sourcesLabel')}
      </legend>
      <p className="mb-1 text-xs text-fg-hint">{t('settings.sourcesHint')}</p>
      {sources.map((source) => (
        <SwitchRow
          key={source.id}
          label={source.name}
          checked={isSourceOn(source.id)}
          disabled={!state}
          onCheckedChange={(on) => setSourceOn(source.id, on)}
        />
      ))}
    </fieldset>
  )
}
