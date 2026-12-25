import { useTranslation } from 'react-i18next'

import { SwitchRow } from '~/ui/switch/SwitchRow'
import { useSongUpdates } from '../hooks/useSongUpdates'
import type { SongSource } from '../providers'
import type { CatalogLibrary } from '../service/songSourcesApi'

/**
 * A library the app takes songs from: whose it is, how many songs it has (as
 * the last check counted them) and whether it is on.
 */
export function SourceRow({
  source,
  listed,
}: {
  source: SongSource
  /** What the public catalog says of it, when it was added from there. */
  listed?: CatalogLibrary
}) {
  const { t } = useTranslation('songDiscovery')
  const { state, isSourceOn, setSourceOn } = useSongUpdates()
  const checked = state?.sources.find((s) => s.sourceId === source.id)
  const count = checked?.songCount ?? source.songCount ?? listed?.songCount
  const from =
    source.origin === 'built-in'
      ? t('libraries.included')
      : (listed?.publisher ?? t('libraries.byLink'))

  return (
    <li className="px-4" data-testid={`song-library-${source.id}`}>
      <SwitchRow
        label={source.name}
        description={
          count === undefined
            ? from
            : `${from} · ${t('libraries.songs', { count })}`
        }
        checked={isSourceOn(source.id)}
        disabled={!state}
        onCheckedChange={(on) => setSourceOn(source.id, on)}
      />
    </li>
  )
}
