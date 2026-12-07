import { useTranslation } from 'react-i18next'

import { isWebApp } from '~/config'
import { useAISearchSettingsStatus } from '~/features/ai-search/hooks'
import type { SettingsStatus } from '~/features/settings/registry'
import { useSongSources } from '~/features/song-discovery/hooks/useSongSources'
import { useLibraryShares } from '~/features/song-sources/hooks/useLibraryShares'

/**
 * The state of what each Songs settings page sets up, as the settings
 * overview and the settings sidebar show it; none while it loads.
 */

export function useGetSongsSettingsStatus(): SettingsStatus | undefined {
  const { t } = useTranslation('songs')
  const { data: sources } = useSongSources()
  if (!sources) return undefined
  return {
    tone: sources.length ? 'ok' : 'off',
    label: t('settingsPages.status.sources', { count: sources.length }),
  }
}

/** Sharing is the church PC's, so the web app shows no state for it. */
export function useShareSongsSettingsStatus(): SettingsStatus | undefined {
  const { t } = useTranslation('songs')
  const { data } = useLibraryShares(!isWebApp)
  if (!data) return undefined
  return {
    tone: data.shares.length ? 'ok' : 'off',
    label: t('settingsPages.status.shares', { count: data.shares.length }),
  }
}

export function useSongSearchSettingsStatus(): SettingsStatus | undefined {
  return useAISearchSettingsStatus('songs_ai_search_config')
}
